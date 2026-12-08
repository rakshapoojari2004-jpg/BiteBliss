import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { updateMyCustomerProfile } from '../../services/customerService';
import { Button, Card } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

export function AccountProfilePage() {
  const { profile, customerProfile, refreshProfile, updatePassword } = useAuth();
  const { settings } = useStore();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    document.title = `Profile & Security — ${settings?.store_name || 'Bite & Bliss'}`;
    setFullName(customerProfile?.full_name || profile?.full_name || '');
    setPhone(customerProfile?.phone || profile?.phone || '');
  }, [customerProfile, profile, settings?.store_name]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Full name is required.');
      return;
    }
    if (!profile?.id) {
      toast.error('Please sign in again to update your profile.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateMyCustomerProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        profileId: profile.id,
        customerId: customerProfile?.id || null,
      });
      await refreshProfile();
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Password confirmation does not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to update password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory">Profile &amp; Security</h1>

      <Card title="Personal Details" subtitle="Used for order updates and delivery coordination">
        <form onSubmit={handleSaveProfile} className="space-y-4 max-w-xl">
          <FormField label="Email Address" htmlFor="prof-email" hint="Primary login email">
            <Input id="prof-email" value={profile?.email || ''} disabled />
          </FormField>
          <FormField label="Full Name" htmlFor="prof-name" required>
            <Input id="prof-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </FormField>
          <FormField label="Phone Number" htmlFor="prof-phone">
            <Input id="prof-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
          </FormField>
          <Button type="submit" loading={savingProfile}>
            Save Profile
          </Button>
        </form>
      </Card>

      <Card title="Account Security" subtitle="Update your sign-in password">
        <form onSubmit={handlePasswordChange} className="space-y-4 max-w-xl">
          <FormField label="New Password" htmlFor="prof-newpass" required>
            <Input
              id="prof-newpass"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
          </FormField>
          <FormField label="Confirm New Password" htmlFor="prof-confpass" required>
            <Input
              id="prof-confpass"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </FormField>
          <Button type="submit" variant="secondary" loading={savingPassword}>
            Update Password
          </Button>
        </form>
      </Card>
    </div>
  );
}
