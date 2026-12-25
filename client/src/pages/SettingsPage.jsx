import { useState } from 'react';
import { Download, LogOut, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/PwaContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { AlertBanner, Avatar, Button, Card, Input, PageHeader } from '../components/ui';
import { formatContactLine } from '../utils/phone';

export function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const { isInstalled, installApp } = usePwa();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    email: user?.email || '',
    upiHandle: user?.upiHandle || '',
  });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const updated = await authApi.updateProfile(profile);
      setUser(updated);
      toast.success('Profile updated');
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await authApi.changePassword(passwords);
      setPasswords({ currentPassword: '', newPassword: '' });
      toast.success('Password updated');
    } catch (err) {
      setError(getApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Profile, appearance, and account security" />
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-5 p-5 sm:p-6">
          <h2 className="text-sm font-medium text-ink">Profile</h2>
          <div className="flex items-center gap-3">
            <Avatar name={user?.name} size="lg" />
            <div>
              <div className="text-sm font-medium text-ink">{user?.name}</div>
              <div className="text-xs text-muted">{formatContactLine(user)} · INR</div>
            </div>
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="Name"
              value={profile.name}
              onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
              required
            />
            <Input
              label="Phone number"
              type="tel"
              placeholder="Enter phone number"
              value={profile.phone}
              onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
            />
            <Input
              label="Email"
              type="email"
              placeholder="Enter email"
              value={profile.email}
              onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
            />
            <Input
              label="UPI handle"
              placeholder="Enter UPI handle"
              value={profile.upiHandle}
              onChange={(e) => setProfile((p) => ({ ...p, upiHandle: e.target.value }))}
            />
            <Button type="submit">Save profile</Button>
          </form>
        </Card>

        <Card className="space-y-6 p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-line pb-5">
            <span className="text-sm font-medium text-ink">Appearance</span>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant={theme === 'light' ? 'primary' : 'secondary'}
                onClick={() => setTheme('light')}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </Button>
              <Button
                size="sm"
                variant={theme === 'dark' ? 'primary' : 'secondary'}
                onClick={() => setTheme('dark')}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </Button>
            </div>
          </div>

          {!isInstalled && (
            <div className="flex items-center justify-between border-b border-line pb-5 lg:hidden">
              <div>
                <div className="text-sm font-medium text-ink">App installation</div>
                <div className="text-xs text-muted">Install TripSplit on your home screen</div>
              </div>
              <Button size="sm" variant="secondary" onClick={installApp}>
                <Download className="h-3.5 w-3.5 text-muted" />
                Install app
              </Button>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4">
            <h2 className="text-sm font-medium text-ink">Password</h2>
            <Input
              label="Current password"
              type="password"
              value={passwords.currentPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, currentPassword: e.target.value }))}
              required
            />
            <Input
              label="New password"
              type="password"
              placeholder="Enter new password (min 8 characters)"
              value={passwords.newPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))}
              required
            />
            <Button type="submit" variant="secondary">
              Update password
            </Button>
          </form>

          <div className="border-t border-line pt-5">
            <Button
              variant="danger"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              <LogOut className="h-4 w-4" />
              Log out
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
