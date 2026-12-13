import { SettingsList } from './Settings'
import Profile from './Profile'

export default function SettingsIndex() {
  return (
    <>
      <SettingsList />
      <div className="hidden md:block"><Profile /></div>
    </>
  )
}
