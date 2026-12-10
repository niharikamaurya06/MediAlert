import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import BottomNavBar from '../components/BottomNavBar'
import Card from '../components/Card'
import TopAppBar from '../components/TopAppBar'
import { DEFAULT_PROFILE, fetchProfile } from '../services/supabaseClient'

export default function Settings() {
  const [profile, setProfile] = useState(DEFAULT_PROFILE)

  useEffect(() => {
    fetchProfile()
      .then((result) => {
        setProfile(result.profile)
      })
      .catch(() => {})
  }, [])

  return (
    <div className="min-h-screen bg-slate-100 pb-28">
      <TopAppBar title="Settings" showProfile />
      <main className="mx-auto max-w-md space-y-5 px-4 pt-20">
        <h1 className="text-4xl font-extrabold text-slate-900">Settings</h1>

        <Card className="px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-slate-400">Patient Profile</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {profile.full_name.trim() || 'Set up your profile'}
              </p>
              <p className="text-xs text-slate-500">
                {profile.device_id || 'ESP32-MEDIALERT-01'}
                {profile.blood_group ? ` • Blood ${profile.blood_group}` : ''}
              </p>
            </div>
            <Link
              to="/profile"
              className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-white"
            >
              Edit Profile
            </Link>
          </div>
        </Card>

        <Card className="space-y-3 px-4 py-4">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-slate-400">Hardware</p>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-600">Linked Hardware</span>
            <span className="font-semibold text-slate-800">{profile.device_id || 'ESP32-MEDIALERT-01'}</span>
          </div>
        </Card>
      </main>
      <BottomNavBar />
    </div>
  )
}
