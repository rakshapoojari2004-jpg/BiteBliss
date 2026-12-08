import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { updateStaffOwnProfile } from '../../services/staffService';
import { Button, Card, StatusBadge } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

export function StaffProfilePage() {
  const { profile, staffRoles, permissions, refreshProfile, updatePassword } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  useEffect(() => {
    document.title = 'Staff Profile — Bite & Bliss';
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
  }, [profile]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Full name is required.');
      return;
    }
    setSaving(true);
    try {
      await updateStaffOwnProfile({
        userId: profile.id,
        fullName: fullName.trim(),
        phone: phone.trim(),
      });
      await refreshProfile();
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Password confirmation does not match.');
      return;
    }
    setSavingPass(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Staff Profile" subtitle="Contact details for operational coordination">
          <form onSubmit={handleSave} className="space-y-4">
            <FormField label="Work Email" htmlFor="sp-prof-email">
              <Input id="sp-prof-email" value={profile?.email || ''} disabled />
            </FormField>
            <FormField label="Full Name" htmlFor="sp-prof-name" required>
              <Input id="sp-prof-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </FormField>
            <FormField label="Phone Number" htmlFor="sp-prof-phone">
              <Input id="sp-prof-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </FormField>
            <Button type="submit" loading={saving}>
              Save Profile
            </Button>
          </form>
        </Card>

        <Card title="Change Password" subtitle="Keep your staff credentials secure">
          <form onSubmit={handlePassword} className="space-y-4">
            <FormField label="New Password" htmlFor="sp-pass-new" required>
              <Input
                id="sp-pass-new"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </FormField>
            <FormField label="Confirm New Password" htmlFor="sp-pass-conf" required>
              <Input
                id="sp-pass-conf"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </FormField>
            <Button type="submit" variant="secondary" loading={savingPass}>
              Update Password
            </Button>
          </form>
        </Card>
      </div>

      <Card title="Assigned Roles & Permissions" subtitle="Enforced in Supabase PostgreSQL RLS">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {staffRoles.map((r) => (
              <StatusBadge key={r} tone="gold">
                {r.replace(/_/g, ' ')}
              </StatusBadge>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {permissions.length === 0 ? (
              <span className="text-xs text-taupe">Full Admin permissions active.</span>
            ) : (
              permissions.map((perm) => (
                <span key={perm} className="px-2.5 py-1 rounded bg-midnight border border-gold-border text-xs text-cream">
                  {perm}
                </span>
              ))
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
