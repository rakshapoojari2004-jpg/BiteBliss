import { useCallback, useEffect, useState } from 'react';
import { Check, Play, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  createStaffTask,
  fetchActiveStaffMembers,
  fetchStaffTasks,
  updateStaffTaskStatus,
} from '../../services/staffService';
import { Button, EmptyState, ErrorBanner, LoadingState, Modal, StatusBadge } from '../../components/common/UI';
import { FormField, Input, Select, Textarea } from '../../components/forms/FormControls';
import { formatDateTime, getErrorMessage } from '../../utils/formatters';

const EMPTY_TASK = {
  title: '',
  description: '',
  task_type: 'general',
  priority: 'normal',
  assigned_to: '',
  due_at: '',
};

const PRIORITY_TONE = {
  low: 'neutral',
  normal: 'neutral',
  high: 'warning',
  urgent: 'danger',
};

export function StaffTasksPage() {
  const { profile, hasPermission } = useAuth();
  const canManage = hasPermission('tasks.manage');
  const toast = useToast();

  const [tasks, setTasks] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_TASK);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tks, members] = await Promise.all([
        fetchStaffTasks({ status: statusFilter }),
        canManage ? fetchActiveStaffMembers().catch(() => []) : Promise.resolve([]),
      ]);
      setTasks(tks);
      setStaffList(members);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load staff tasks.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, canManage]);

  useEffect(() => {
    document.title = 'Operational Tasks — Bite & Bliss Staff';
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Task title is required.');
      return;
    }
    setSaving(true);
    try {
      await createStaffTask({
        title: form.title.trim(),
        description: form.description.trim() || null,
        task_type: form.task_type,
        priority: form.priority,
        assigned_to: form.assigned_to || profile.id,
        assigned_by: profile.id,
        due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      });
      toast.success('Operational task created.');
      setModalOpen(false);
      setForm(EMPTY_TASK);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTransition = async (taskId, nextStatus) => {
    try {
      await updateStaffTaskStatus({ taskId, status: nextStatus });
      toast.success(`Task marked ${nextStatus.replace(/_/g, ' ')}.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
          <option value="">All Task Statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </Select>

        {canManage && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Assign Task
          </Button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingState message="Loading tasks..." />
      ) : tasks.length === 0 ? (
        <EmptyState title="No tasks assigned" description="Assigned operational tasks will appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tasks.map((task) => (
            <article key={task.id} className="rounded-xl bg-charcoal border border-gold-border/80 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl text-ivory">{task.title}</h2>
                  <p className="text-xs text-taupe capitalize">
                    {task.task_type} • Assignee: {task.assignee?.full_name || task.assignee?.email || 'Unassigned'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge tone={PRIORITY_TONE[task.priority] || 'neutral'}>{task.priority}</StatusBadge>
                  <StatusBadge tone={task.status === 'completed' ? 'success' : task.status === 'in_progress' ? 'gold' : 'neutral'}>
                    {task.status.replace(/_/g, ' ')}
                  </StatusBadge>
                </div>
              </div>

              {task.description && <p className="text-sm text-cream">{task.description}</p>}
              {task.due_at && <p className="text-xs text-taupe">Due: {formatDateTime(task.due_at)}</p>}

              <div className="flex flex-wrap gap-2 pt-2 border-t border-gold-border/50">
                {task.status === 'pending' && (
                  <Button size="sm" variant="secondary" onClick={() => handleTransition(task.id, 'in_progress')}>
                    <Play className="w-3.5 h-3.5" /> Start Task
                  </Button>
                )}
                {(task.status === 'pending' || task.status === 'in_progress') && (
                  <Button size="sm" onClick={() => handleTransition(task.id, 'completed')}>
                    <Check className="w-3.5 h-3.5" /> Mark Complete
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="Assign Operational Task" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <FormField label="Task Title" htmlFor="tk-title" required>
            <Input id="tk-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Category" htmlFor="tk-type">
              <Select id="tk-type" value={form.task_type} onChange={(e) => setForm((f) => ({ ...f, task_type: e.target.value }))}>
                <option value="general">General</option>
                <option value="preparation">Preparation</option>
                <option value="verification">Order Verification</option>
                <option value="delivery">Delivery</option>
                <option value="inventory">Inventory</option>
              </Select>
            </FormField>
            <FormField label="Priority" htmlFor="tk-prio">
              <Select id="tk-prio" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </FormField>
            <FormField label="Assign To" htmlFor="tk-staff">
              <Select id="tk-staff" value={form.assigned_to} onChange={(e) => setForm((f) => ({ ...f, assigned_to: e.target.value }))}>
                <option value="">Myself</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name || s.email} ({(s.roles || []).join(', ')})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Due Date/Time" htmlFor="tk-due">
              <Input id="tk-due" type="datetime-local" value={form.due_at} onChange={(e) => setForm((f) => ({ ...f, due_at: e.target.value }))} />
            </FormField>
          </div>
          <FormField label="Instructions" htmlFor="tk-desc">
            <Textarea id="tk-desc" rows={3} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </FormField>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create Task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
