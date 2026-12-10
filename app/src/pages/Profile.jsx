import { useEffect, useMemo, useState } from 'react'
import BottomNavBar from '../components/BottomNavBar'
import Card from '../components/Card'
import TopAppBar from '../components/TopAppBar'
import {
  DEFAULT_PROFILE,
  fetchActiveReminders,
  fetchHistoryLog,
  fetchProfile,
  saveProfile,
} from '../services/supabaseClient'

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

const getInitials = (name) => {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return ''
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

export default function Profile() {
  const [profile, setProfile] = useState(DEFAULT_PROFILE)
  const [stats, setStats] = useState({ activeReminders: 0, totalTaken: 0, adherence: 100 })
  const [loading, setLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [tableMissing, setTableMissing] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let mounted = true

    const loadProfileAndStats = async () => {
      try {
        const [profileResult, reminders, history] = await Promise.all([
          fetchProfile(),
          fetchActiveReminders(),
          fetchHistoryLog(),
        ])

        if (!mounted) return

        setProfile(profileResult.profile)
        setTableMissing(profileResult.tableMissing)

        const sevenDaysAgo = new Date()
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)
        const recent = history.filter((entry) => new Date(entry.date) >= sevenDaysAgo)
        const recentTaken = recent.filter((entry) => entry.status === 'taken').length
        const adherence = recent.length ? Math.round((recentTaken / recent.length) * 100) : 100
        const totalTaken = history.filter((entry) => entry.status === 'taken').length

        setStats({
          activeReminders: reminders.length,
          totalTaken,
          adherence,
        })
      } catch (error) {
        if (mounted) {
          setErrorMessage(error?.message || 'Unable to load profile information.')
        }
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    }

    loadProfileAndStats()
    return () => {
      mounted = false
    }
  }, [])

  const initials = useMemo(() => getInitials(profile.full_name), [profile.full_name])

  const updateField = (field) => (event) => {
    setStatusMessage('')
    setErrorMessage('')
    setProfile((current) => ({ ...current, [field]: event.target.value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setStatusMessage('')
    setErrorMessage('')

    if (!profile.full_name.trim()) {
      setErrorMessage('Please enter your full name.')
      return
    }

    setIsSaving(true)
    try {
      const result = await saveProfile(profile)
      setProfile(result.profile)
      setTableMissing(result.tableMissing)
      setStatusMessage(
        result.synced
          ? 'Profile saved to Supabase.'
          : 'Saved locally. Run database/schema.sql in Supabase to sync to cloud.',
      )
    } catch (error) {
      setErrorMessage(error?.message || 'Failed to save profile.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-32">
      <TopAppBar title="Profile" showBack />
      <main className="mx-auto max-w-md px-4 pt-20">
        <Card className="mb-5 px-5 py-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xl font-extrabold text-primary">
              {initials || <span className="material-symbols-outlined text-3xl">person</span>}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-extrabold text-slate-900">
                {profile.full_name.trim() || 'Patient Profile'}
              </h1>
              <p className="truncate text-xs font-medium text-slate-500">
                Device: {profile.device_id || 'ESP32-MEDIALERT-01'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {profile.blood_group && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-primary">
                    Blood {profile.blood_group}
                  </span>
                )}
                {profile.age !== '' && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                    Age {profile.age}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-3 text-center">
            <div>
              <p className="text-xl font-extrabold text-slate-900">{stats.activeReminders}</p>
              <p className="text-[11px] font-medium text-slate-500">Active Alarms</p>
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900">{stats.totalTaken}</p>
              <p className="text-[11px] font-medium text-slate-500">Doses Taken</p>
            </div>
            <div>
              <p className="text-xl font-extrabold text-primary">{stats.adherence}%</p>
              <p className="text-[11px] font-medium text-slate-500">7d Adherence</p>
            </div>
          </div>
        </Card>

        {tableMissing && (
          <div className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
            The <code className="font-bold">profiles</code> table is not in Supabase yet. Changes are stored locally until you run <code className="font-bold">database/schema.sql</code> in the Supabase SQL Editor.
          </div>
        )}

        {statusMessage && (
          <div className="mb-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
            {errorMessage}
          </div>
        )}

        {loading ? (
          <Card className="px-4 py-5 text-slate-500">Loading profile...</Card>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <section>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
                Personal &amp; Medical Info
              </p>
              <Card className="space-y-4 px-4 py-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Full Name</label>
                  <input
                    type="text"
                    value={profile.full_name}
                    onChange={updateField('full_name')}
                    placeholder="e.g. Niharika Maurya"
                    className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Age</label>
                    <input
                      type="number"
                      min="0"
                      max="130"
                      value={profile.age}
                      onChange={updateField('age')}
                      placeholder="e.g. 22"
                      className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Blood Group</label>
                    <select
                      value={profile.blood_group}
                      onChange={updateField('blood_group')}
                      className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-primary/30"
                    >
                      {BLOOD_GROUPS.map((group) => (
                        <option key={group || 'unset'} value={group}>
                          {group || 'Select'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Allergies</label>
                  <input
                    type="text"
                    value={profile.allergies}
                    onChange={updateField('allergies')}
                    placeholder="e.g. Penicillin, Peanuts (or None)"
                    className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Medical Conditions</label>
                  <textarea
                    rows={2}
                    value={profile.medical_conditions}
                    onChange={updateField('medical_conditions')}
                    placeholder="e.g. Asthma, Vitamin D deficiency"
                    className="w-full resize-none rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </Card>
            </section>

            <section>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
                Caregiver &amp; Doctor Contacts
              </p>
              <Card className="space-y-4 px-4 py-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Emergency Contact</label>
                    <input
                      type="text"
                      value={profile.emergency_contact_name}
                      onChange={updateField('emergency_contact_name')}
                      placeholder="Contact name"
                      className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Emergency Phone</label>
                    <input
                      type="tel"
                      value={profile.emergency_contact_phone}
                      onChange={updateField('emergency_contact_phone')}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Primary Doctor</label>
                    <input
                      type="text"
                      value={profile.doctor_name}
                      onChange={updateField('doctor_name')}
                      placeholder="Dr. Sharma"
                      className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Doctor Phone</label>
                    <input
                      type="tel"
                      value={profile.doctor_phone}
                      onChange={updateField('doctor_phone')}
                      placeholder="+91 98765 00000"
                      className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>
              </Card>
            </section>

            <section>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
                Smart Box Hardware
              </p>
              <Card className="px-4 py-4">
                <label className="mb-1 block text-xs font-semibold text-slate-500">ESP32 Device ID</label>
                <input
                  type="text"
                  value={profile.device_id}
                  onChange={updateField('device_id')}
                  placeholder="ESP32-MEDIALERT-01"
                  className="w-full rounded-xl border-0 bg-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                />
              </Card>
            </section>

            <button
              type="submit"
              disabled={isSaving}
              className="flex h-14 w-full items-center justify-center rounded-2xl bg-primary text-base font-bold text-white shadow-[0_12px_28px_rgba(10,93,192,0.34)] disabled:opacity-60"
            >
              {isSaving ? 'Saving Profile...' : 'Save Profile'}
            </button>
          </form>
        )}
      </main>
      <BottomNavBar />
    </div>
  )
}
