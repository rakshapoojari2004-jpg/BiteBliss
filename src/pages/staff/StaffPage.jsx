import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../hooks/useConfirm';
import {
  fetchStaffDirectory,
  manageStaffRole,
  provisionStaffAccount,
  saveRoleWithPermissions,
} from '../../services/operationsService';
import { Button, Card, ConfirmDialog, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { formatDate, getErrorMessage, slugify } from '../../utils/formatters';

const EMPTY_PROVISION = {
  mode: 'create',
  fullName: '',
  email: '',
  phone: '',
  roleCode: 'bakery_staff',
  password: '',
};

const EMPTY_ROLE_FORM = {
  code: '',
  name: '',
  description: '',
  isStaffRole: true,
  permissionCodes: ['staff_portal.access'],
  isEditing: false,
};

export function StaffPage() {
  const { hasRole, hasPermission } = useAuth();
  const canManage = hasPermission('staff.manage');
  const isAdmin = hasRole('admin');
  const toast = useToast();
  const { dialog, confirm } = useConfirm();

  const [profiles, setProfiles] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedUser, setSelectedUser] = useState(null);
  const [roleToAssign, setRoleToAssign] = useState('manager');
  const [saving, setSaving] = useState(false);

  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provisionForm, setProvisionForm] = useState(EMPTY_PROVISION);
  const [provisioning, setProvisioning] = useState(false);

  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleForm, setRoleForm] = useState(EMPTY_ROLE_FORM);
  const [savingRole, setSavingRole] = useState(false);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('staff');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchStaffDirectory();
      setProfiles(data.profiles);
      setRoles(data.roles);
      setPermissions(data.permissions || []);
      return data.profiles;
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load staff directory.'));
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const permissionsByModule = useMemo(() => {
    const map = {};
    permissions.forEach((p) => {
      const mod = p.module || 'general';
      if (!map[mod]) map[mod] = [];
      map[mod].push(p);
    });
    return map;
  }, [permissions]);

  const handleToggleRole = async (userId, roleCode, assign) => {
    if (!assign) {
      const ok = await confirm({
        title: 'Remove Role',
        message: `Remove "${roleCode}" role from this account?`,
        confirmLabel: 'Remove Role',
        danger: true,
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      await manageStaffRole({ targetUserId: userId, roleCode, assign });
      toast.success('Role updated.');
      const freshProfiles = await load();
      setSelectedUser((prev) => (prev ? freshProfiles.find((p) => p.id === prev.id) || null : null));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (user, nextActive) => {
    const firstRole = user.user_roles?.[0]?.roles?.code || 'customer';
    try {
      await manageStaffRole({
        targetUserId: user.id,
        roleCode: firstRole,
        assign: Boolean(user.user_roles?.length),
        isActive: nextActive,
      });
      toast.success(`Account ${nextActive ? 'activated' : 'deactivated'}.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleProvisionStaff = async (e) => {
    e.preventDefault();
    if (!provisionForm.fullName.trim() || !provisionForm.email.trim()) {
      toast.error('Full name and email are required.');
      return;
    }
    if (provisionForm.mode === 'create' && provisionForm.password.length < 8) {
      toast.error('Initial password must be at least 8 characters.');
      return;
    }
    setProvisioning(true);
    try {
      const res = await provisionStaffAccount(provisionForm);
      toast.success(
        provisionForm.mode === 'invite'
          ? `Invitation sent to ${provisionForm.email}.`
          : res?.needs_email_confirmation
          ? `Staff account created for ${provisionForm.email}. Confirm email (if enabled) then sign in at /staff/login.`
          : `Staff account created for ${provisionForm.email}. They can now sign in at /staff/login.`
      );
      setProvisionOpen(false);
      setProvisionForm(EMPTY_PROVISION);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setProvisioning(false);
    }
  };

  const openCreateRole = () => {
    setRoleForm({
      ...EMPTY_ROLE_FORM,
      permissionCodes: ['staff_portal.access'],
      isEditing: false,
    });
    setRoleModalOpen(true);
  };

  const openEditRole = (role) => {
    setRoleForm({
      code: role.code,
      name: role.name || '',
      description: role.description || '',
      isStaffRole: Boolean(role.is_staff_role),
      permissionCodes: (role.role_permissions || []).map((rp) => rp.permissions?.code).filter(Boolean),
      isEditing: true,
    });
    setRoleModalOpen(true);
  };

  const toggleRolePermission = (permCode) => {
    setRoleForm((prev) => {
      const exists = prev.permissionCodes.includes(permCode);
      return {
        ...prev,
        permissionCodes: exists
          ? prev.permissionCodes.filter((c) => c !== permCode)
          : [...prev.permissionCodes, permCode],
      };
    });
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    const cleanCode = (roleForm.code || slugify(roleForm.name).replace(/-/g, '_')).trim().toLowerCase();
    if (!cleanCode || cleanCode.length < 2 || !roleForm.name.trim()) {
      toast.error('Role name and valid role code (min 2 chars) are required.');
      return;
    }
    setSavingRole(true);
    try {
      await saveRoleWithPermissions({
        code: cleanCode,
        name: roleForm.name.trim(),
        description: roleForm.description.trim(),
        isStaffRole: roleForm.isStaffRole,
        permissionCodes: roleForm.permissionCodes,
      });
      toast.success(roleForm.isEditing ? `Role "${roleForm.name}" updated.` : `Role "${roleForm.name}" created.`);
      setRoleModalOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingRole(false);
    }
  };

  const columns = [
    {
      key: 'full_name',
      label: 'User Profile',
      render: (p) => (
        <div>
          <p className="font-medium text-ivory">{p.full_name || 'Unnamed User'}</p>
          <p className="text-xs text-taupe">{p.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'roles',
      label: 'Assigned Roles',
      render: (p) =>
        (p.user_roles || []).length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {p.user_roles.map((ur) => (
              <StatusBadge key={ur.role_id} tone={ur.roles?.code === 'admin' ? 'gold' : 'neutral'}>
                {ur.roles?.name || ur.roles?.code}
              </StatusBadge>
            ))}
          </div>
        ) : (
          <span className="text-xs text-taupe">No role assigned</span>
        ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (p) => (
        <StatusBadge tone={p.is_active ? 'success' : 'danger'}>
          {p.is_active ? 'Active' : 'Deactivated'}
        </StatusBadge>
      ),
    },
    { key: 'created_at', label: 'Created', render: (p) => formatDate(p.created_at) },
    {
      key: 'actions',
      label: 'Manage',
      render: (p) =>
        canManage ? (
          <Button variant="secondary" size="sm" onClick={() => setSelectedUser(p)}>
            <ShieldCheck className="w-3.5 h-3.5" /> Roles &amp; Status
          </Button>
        ) : (
          <span className="text-xs text-taupe">View only</span>
        ),
    },
  ];

  const filteredProfiles = profiles.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (p.full_name || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    const staffAssigned = (p.user_roles || []).some(
      (ur) => ur.roles?.is_staff_role || (ur.roles?.code && ur.roles.code !== 'customer')
    );
    if (roleFilter === 'staff') {
      return staffAssigned;
    }
    if (roleFilter === 'customers_only') {
      return !staffAssigned;
    }
    if (roleFilter !== 'all') {
      return (p.user_roles || []).some((ur) => ur.roles?.code === roleFilter);
    }
    return true;
  });

  const assignableStaffRoles = roles.filter((r) => r.code !== 'customer');

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-charcoal border border-gold-border/70 p-4 flex flex-wrap items-center justify-between gap-4 text-xs text-cream">
        <div className="space-y-1 max-w-2xl">
          <p className="font-semibold text-gold-light">Staff Account Provisioning &amp; Role Control</p>
          <p>
            Create staff accounts, assign multiple roles, and define custom role permission sets for your bakery team.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <Button variant="secondary" onClick={openCreateRole}>
                <Plus className="w-4 h-4" /> Add New Role
              </Button>
            )}
            <Button
              onClick={() => {
                setProvisionForm({
                  ...EMPTY_PROVISION,
                  roleCode: assignableStaffRoles.find((r) => r.code === 'bakery_staff')?.code || assignableStaffRoles[0]?.code || 'manager',
                });
                setProvisionOpen(true);
              }}
            >
              <UserPlus className="w-4 h-4" /> Create / Invite Staff
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search user by name or email..."
          className="max-w-xs"
        />
        <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-64">
          <option value="staff">Staff &amp; Admin Team</option>
          {assignableStaffRoles.map((r) => (
            <option key={r.id} value={r.code}>
              {r.name} ({r.code})
            </option>
          ))}
          <option value="customers_only">Customer Accounts (Non-Staff)</option>
          <option value="all">All Accounts</option>
        </Select>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={filteredProfiles}
        loading={loading}
        emptyTitle="No matching staff members found"
        emptyDescription="Create a staff account above. Customer sign-ups stay in Customers unless promoted by an Admin."
      />

      <Card
        title="Configured Role Permission Matrix"
        subtitle="Enforced in PostgreSQL RLS & role_permissions"
        action={
          isAdmin && (
            <Button variant="secondary" size="sm" onClick={openCreateRole}>
              <Plus className="w-4 h-4" /> Add Role
            </Button>
          )
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {roles.map((r) => (
            <div key={r.id} className="rounded-lg bg-midnight border border-gold-border/60 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-lg text-gold-light">{r.name}</h3>
                  <StatusBadge tone={r.is_staff_role ? 'gold' : 'neutral'}>{r.code}</StatusBadge>
                </div>
                <p className="text-xs text-taupe">{r.description || 'Custom role'}</p>
                <p className="text-xs text-cream pt-1 leading-relaxed">
                  Permissions ({r.role_permissions?.length || 0}):{' '}
                  {(r.role_permissions || []).length > 0
                    ? r.role_permissions.map((rp) => rp.permissions?.code).join(', ')
                    : 'No permissions assigned'}
                </p>
              </div>
              {isAdmin && r.code !== 'admin' && (
                <div className="pt-2 border-t border-gold-border/40 flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => openEditRole(r)}>
                    <Pencil className="w-3.5 h-3.5" /> Edit Permissions
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Manage User Roles & Active Modal */}
      <Modal
        open={Boolean(selectedUser)}
        title={`Manage Access — ${selectedUser?.full_name || selectedUser?.email || ''}`}
        onClose={() => setSelectedUser(null)}
        maxWidth="max-w-lg"
      >
        {selectedUser && (
          <div className="space-y-5">
            <Toggle
              id="staff-active"
              label="Account Active"
              description="Deactivated accounts are immediately blocked from signing in or querying staff/admin tables."
              checked={selectedUser.is_active}
              onChange={(v) => {
                handleToggleActive(selectedUser, v);
                setSelectedUser((prev) => ({ ...prev, is_active: v }));
              }}
            />

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wider text-cream">Current Roles</p>
              <div className="flex flex-wrap gap-2">
                {(selectedUser.user_roles || []).length === 0 ? (
                  <span className="text-xs text-taupe">No roles assigned.</span>
                ) : (
                  selectedUser.user_roles.map((ur) => (
                    <div key={ur.role_id} className="flex items-center gap-2 rounded-lg bg-midnight border border-gold-border px-3 py-1.5 text-xs">
                      <span>{ur.roles?.name}</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleToggleRole(selectedUser.id, ur.roles?.code, false)}
                        className="text-danger hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-end gap-3 pt-2 border-t border-gold-border/50">
              <div className="flex-1">
                <label htmlFor="assign-role" className="block text-xs uppercase text-cream mb-1">
                  Assign Role
                </label>
                <Select id="assign-role" value={roleToAssign} onChange={(e) => setRoleToAssign(e.target.value)}>
                  {assignableStaffRoles.map((r) => (
                    <option key={r.id} value={r.code}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </Select>
              </div>
              <Button loading={saving} onClick={() => handleToggleRole(selectedUser.id, roleToAssign, true)}>
                Assign Role
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Provision Staff Account Modal */}
      <Modal
        open={provisionOpen}
        title="Create or Invite Staff Member"
        onClose={() => setProvisionOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleProvisionStaff} className="space-y-4">
          <FormField label="Provisioning Mode" htmlFor="sp-mode">
            <Select
              id="sp-mode"
              value={provisionForm.mode}
              onChange={(e) => setProvisionForm((f) => ({ ...f, mode: e.target.value }))}
            >
              <option value="create">Create Account Immediately (With initial password)</option>
              <option value="invite">Send Email Invite (Requires Edge Function)</option>
            </Select>
          </FormField>
          <FormField label="Full Name" htmlFor="sp-name" required>
            <Input
              id="sp-name"
              value={provisionForm.fullName}
              onChange={(e) => setProvisionForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Rohan Kulkarni"
            />
          </FormField>
          <FormField label="Staff Email" htmlFor="sp-email" required>
            <Input
              id="sp-email"
              type="email"
              value={provisionForm.email}
              onChange={(e) => setProvisionForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="rohan@biteandbliss.in"
            />
          </FormField>
          <FormField label="Phone (Optional)" htmlFor="sp-phone">
            <Input
              id="sp-phone"
              type="tel"
              value={provisionForm.phone}
              onChange={(e) => setProvisionForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="+91 98765 43210"
            />
          </FormField>
          <FormField label="Initial Staff Role" htmlFor="sp-role" required>
            <Select
              id="sp-role"
              value={provisionForm.roleCode}
              onChange={(e) => setProvisionForm((f) => ({ ...f, roleCode: e.target.value }))}
            >
              {assignableStaffRoles.map((r) => (
                <option key={r.id} value={r.code}>
                  {r.name} ({r.code})
                </option>
              ))}
            </Select>
          </FormField>
          {provisionForm.mode === 'create' && (
            <FormField label="Initial Password" htmlFor="sp-pass" required hint="Minimum 8 characters">
              <Input
                id="sp-pass"
                type="password"
                value={provisionForm.password}
                onChange={(e) => setProvisionForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="••••••••"
              />
            </FormField>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setProvisionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={provisioning}>
              {provisionForm.mode === 'invite' ? 'Send Invitation' : 'Create Staff Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Role & Permissions Modal */}
      <Modal
        open={roleModalOpen}
        title={roleForm.isEditing ? `Edit Role — ${roleForm.name}` : 'Create New Role'}
        onClose={() => setRoleModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Role Name" htmlFor="rl-name" required>
              <Input
                id="rl-name"
                value={roleForm.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setRoleForm((f) => ({
                    ...f,
                    name,
                    code: f.isEditing ? f.code : slugify(name).replace(/-/g, '_'),
                  }));
                }}
                placeholder="e.g. Pastry Chef"
              />
            </FormField>
            <FormField label="Role Code" htmlFor="rl-code" required>
              <Input
                id="rl-code"
                value={roleForm.code}
                disabled={roleForm.isEditing}
                onChange={(e) => setRoleForm((f) => ({ ...f, code: slugify(e.target.value).replace(/-/g, '_') }))}
                placeholder="pastry_chef"
              />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="rl-desc">
            <Textarea
              id="rl-desc"
              rows={2}
              value={roleForm.description}
              onChange={(e) => setRoleForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Operational responsibilities for this role..."
            />
          </FormField>

          <Toggle
            id="rl-staff"
            label="Staff Operations Portal Access"
            description="Marks this role as a staff role allowed in /staff/* operations."
            checked={roleForm.isStaffRole}
            onChange={(v) => setRoleForm((f) => ({ ...f, isStaffRole: v }))}
          />

          <div className="space-y-3 pt-2 border-t border-gold-border/50">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold-light">
              Assigned Permissions ({roleForm.permissionCodes.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
              {Object.entries(permissionsByModule).map(([mod, perms]) => (
                <div key={mod} className="rounded-lg bg-midnight border border-gold-border/60 p-3 space-y-2">
                  <p className="text-[11px] uppercase tracking-wider text-gold font-semibold">{mod}</p>
                  {perms.map((p) => (
                    <label key={p.code} className="flex items-start gap-2 text-xs text-cream cursor-pointer">
                      <input
                        type="checkbox"
                        checked={roleForm.permissionCodes.includes(p.code)}
                        onChange={() => toggleRolePermission(p.code)}
                        className="mt-0.5 accent-[#C9A45C]"
                      />
                      <span>
                        <strong className="text-ivory">{p.code}</strong>
                        {p.description ? <span className="block text-[11px] text-taupe">{p.description}</span> : null}
                      </span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingRole}>
              {roleForm.isEditing ? 'Save Role & Permissions' : 'Create Role'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog dialog={dialog} />
    </div>
  );
}
