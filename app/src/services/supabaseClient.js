import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
        'Missing Supabase environment variables. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env.local file.',
    )
}

export const fetchActiveReminders = async () => {
    const { data, error } = await supabase
        .from('reminders')
        .select('*')
        .eq('active', true)
        .order('time', { ascending: true })

    if (error) {
        throw error
    }

    return data ?? []
}

export const insertReminder = async (payload) => {
    const { data, error } = await supabase.from('reminders').insert(payload).select('*').single()

    if (error) {
        throw error
    }

    return data
}

export const fetchHistoryLog = async () => {
    const { data, error } = await supabase.from('history').select('*').order('date', { ascending: false }).order('id', { ascending: false })

    if (error) {
        throw error
    }

    return data ?? []
}

export const deleteReminderById = async (id) => {
    const { error } = await supabase.from('reminders').delete().eq('id', id)
    if (error) {
        throw error
    }
}

export const clearHistory = async () => {
    const { error } = await supabase.from('history').delete().gte('id', 0)
    if (error) {
        throw error
    }
}

export const markReminderTaken = async ({ reminderId, medicine, scheduledTime, takenTime, date, trigger }) => {
    const { error: reminderError } = await supabase
        .from('reminders')
        .update({
            status: 'taken',
            taken_time: takenTime,
        })
        .eq('id', reminderId)

    if (reminderError) {
        throw reminderError
    }

    const { data: existingRow, error: findError } = await supabase
        .from('history')
        .select('id')
        .eq('medicine', medicine)
        .eq('scheduled_time', scheduledTime)
        .eq('date', date)
        .maybeSingle()

    if (findError) {
        throw findError
    }

    let historyError = null
    if (existingRow?.id) {
        const { error } = await supabase
            .from('history')
            .update({
                taken_time: takenTime,
                status: 'taken',
                trigger,
            })
            .eq('id', existingRow.id)
        historyError = error
    } else {
        const { error } = await supabase.from('history').insert({
            medicine,
            scheduled_time: scheduledTime,
            taken_time: takenTime,
            status: 'taken',
            date,
            trigger,
        })
        historyError = error
    }

    if (historyError) {
        throw historyError
    }

    // Defer reset to active/pending until the next minute boundary (+ 2 s buffer).
    // Resetting immediately causes the firmware to re-fetch the reminder while the
    // clock still shows the scheduled minute and ring the buzzer a second time.
    const now = new Date()
    const msUntilReset = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 2000
    setTimeout(async () => {
        await supabase
            .from('reminders')
            .update({ active: true, status: 'pending', taken_time: null })
            .eq('id', reminderId)
    }, msUntilReset)
}

const PROFILE_STORAGE_KEY = 'medialert_profile_v1'

export const DEFAULT_PROFILE = {
    full_name: '',
    age: '',
    blood_group: '',
    allergies: '',
    medical_conditions: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    doctor_name: '',
    doctor_phone: '',
    device_id: 'ESP32-MEDIALERT-01',
}

const isMissingProfilesTableError = (error) => {
    const code = error?.code || ''
    const message = String(error?.message || '')
    return code === 'PGRST205' || code === '42P01' || message.includes('public.profiles')
}

const readLocalProfile = () => {
    try {
        const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY)
        return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : { ...DEFAULT_PROFILE }
    } catch {
        return { ...DEFAULT_PROFILE }
    }
}

const writeLocalProfile = (profile) => {
    try {
        window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile))
    } catch {
        // Ignore storage quota errors
    }
}

const normalizeProfileForUi = (row) => ({
    ...DEFAULT_PROFILE,
    ...row,
    age: row?.age === null || row?.age === undefined ? '' : String(row.age),
})

export const fetchProfile = async () => {
    const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('id', { ascending: true })
        .limit(1)
        .maybeSingle()

    if (error) {
        if (isMissingProfilesTableError(error)) {
            return { profile: readLocalProfile(), synced: false, tableMissing: true }
        }
        throw error
    }

    if (!data) {
        return { profile: readLocalProfile(), synced: true, tableMissing: false }
    }

    const normalized = normalizeProfileForUi(data)
    writeLocalProfile(normalized)
    return { profile: normalized, synced: true, tableMissing: false }
}

export const saveProfile = async (profileInput) => {
    const trimmedAge = String(profileInput.age ?? '').trim()
    const parsedAge = trimmedAge === '' ? null : Number(trimmedAge)
    if (parsedAge !== null && (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 130)) {
        throw new Error('Age must be a whole number between 0 and 130.')
    }

    const payload = {
        id: profileInput.id || 1,
        full_name: String(profileInput.full_name || '').trim(),
        age: parsedAge,
        blood_group: String(profileInput.blood_group || '').trim(),
        allergies: String(profileInput.allergies || '').trim(),
        medical_conditions: String(profileInput.medical_conditions || '').trim(),
        emergency_contact_name: String(profileInput.emergency_contact_name || '').trim(),
        emergency_contact_phone: String(profileInput.emergency_contact_phone || '').trim(),
        doctor_name: String(profileInput.doctor_name || '').trim(),
        doctor_phone: String(profileInput.doctor_phone || '').trim(),
        device_id: String(profileInput.device_id || 'ESP32-MEDIALERT-01').trim() || 'ESP32-MEDIALERT-01',
        updated_at: new Date().toISOString(),
    }

    writeLocalProfile(normalizeProfileForUi(payload))

    const { data, error } = await supabase
        .from('profiles')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single()

    if (error) {
        if (isMissingProfilesTableError(error)) {
            return { profile: normalizeProfileForUi(payload), synced: false, tableMissing: true }
        }
        throw error
    }

    const normalized = normalizeProfileForUi(data)
    writeLocalProfile(normalized)
    return { profile: normalized, synced: true, tableMissing: false }
}
