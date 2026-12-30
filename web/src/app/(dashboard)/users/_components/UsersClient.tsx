'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  createUserSchema,
  formatDateTime,
  hasPermission,
  updateUserSchema,
  useDebouncedValue,
  WaseelApiError,
  type Role,
  type User,
} from '@shared';
import {
  Edit3,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore, waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';

type TabKey = 'users' | 'roles';
type ActiveFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

function extractRolePermissions(role: Role): string[] {
  if (!role.permissions) return [];
  return role.permissions
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      return entry.permission?.code ?? entry.code ?? '';
    })
    .filter(Boolean);
}

export default function UsersClient() {
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, 'users:manage');

  const [activeTab, setActiveTab] = useState<TabKey>('users');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('ALL');

  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    roleId: '',
  });
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createApiError, setCreateApiError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    roleId: '',
    isActive: true,
    password: '',
  });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editApiError, setEditApiError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [userList, roleList] = await Promise.all([
          waseelApi.users.list({
            search: debouncedSearch.trim() || undefined,
            isActive: activeFilter === 'ALL' ? undefined : activeFilter === 'ACTIVE',
          }),
          waseelApi.users.listRoles(),
        ]);
        if (cancelled) return;
        setUsers(userList);
        setRoles(roleList);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل المستخدمين والأدوار');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, activeFilter, reloadTick]);

  function triggerReload() {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }

  function openCreateModal() {
    const defaultRole = roles.find((r) => r.name === 'OPERATOR')?.id ?? roles[0]?.id ?? '';
    setCreateForm({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      roleId: defaultRole,
    });
    setCreateErrors({});
    setCreateApiError(null);
    setCreateOpen(true);
  }

  function openEditModal(u: User) {
    setEditingUser(u);
    setEditForm({
      fullName: u.fullName,
      phone: u.phone ?? '',
      roleId: u.role?.id ?? u.roleId ?? '',
      isActive: u.isActive,
      password: '',
    });
    setEditErrors({});
    setEditApiError(null);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setCreateErrors({});
    setCreateApiError(null);

    const parsed = createUserSchema.safeParse(createForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setCreateErrors(errs);
      return;
    }

    setCreating(true);
    try {
      await waseelApi.users.create({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone || undefined,
        password: parsed.data.password,
        roleId: parsed.data.roleId,
      });
      setCreateOpen(false);
      setSuccessMsg(`تم إنشاء حساب المستخدم "${parsed.data.fullName}" بنجاح`);
      triggerReload();
    } catch (err) {
      setCreateApiError(err instanceof WaseelApiError ? err.message : 'تعذر إنشاء المستخدم');
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateUser(e: FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setEditErrors({});
    setEditApiError(null);

    const parsed = updateUserSchema.safeParse({
      fullName: editForm.fullName,
      phone: editForm.phone,
      roleId: editForm.roleId || undefined,
      isActive: editForm.isActive,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setEditErrors(errs);
      return;
    }

    if (editForm.password && editForm.password.length < 8) {
      setEditErrors({ password: 'كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل' });
      return;
    }

    setUpdating(true);
    try {
      await waseelApi.users.update(editingUser.id, {
        fullName: parsed.data.fullName,
        phone: parsed.data.phone || undefined,
        roleId: parsed.data.roleId,
        isActive: parsed.data.isActive,
        password: editForm.password.trim() || undefined,
      });
      setSuccessMsg(`تم تحديث حساب "${editingUser.fullName}" بنجاح`);
      setEditingUser(null);
      triggerReload();
    } catch (err) {
      setEditApiError(err instanceof WaseelApiError ? err.message : 'تعذر تحديث بيانات المستخدم');
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="المستخدمون والصلاحيات"
        subtitle="إدارة حسابات الموظفين والأدوار ومصفوفة صلاحيات RBAC"
        action={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={loading}
              onClick={triggerReload}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            >
              تحديث
            </Button>
            {canManage && (
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
              >
                إضافة مستخدم
              </Button>
            )}
          </>
        }
      />

      {error && <Alert tone="error" message={error} />}
      {successMsg && <Alert tone="success" message={successMsg} />}

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'users', label: `المستخدمون (${users.length})` },
            { key: 'roles', label: `الأدوار والصلاحيات (${roles.length})` },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-xl border px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                selected
                  ? 'border-primary/40 bg-primary-tint text-primary'
                  : 'border-border bg-surface text-text-secondary hover:text-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'users' ? (
        <div className="space-y-4">
          <Card>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-7">
                <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
                  بحث بالاسم أو البريد الإلكتروني
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setLoading(true);
                    }}
                    placeholder="ابحث عن موظف..."
                    className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="md:col-span-5">
                <span className="mb-1.5 block text-[13px] font-medium text-text-secondary">
                  الحالة
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { value: 'ALL', label: 'الكل' },
                      { value: 'ACTIVE', label: 'نشط' },
                      { value: 'INACTIVE', label: 'موقوف' },
                    ] as const
                  ).map((chip) => {
                    const selected = activeFilter === chip.value;
                    return (
                      <button
                        key={chip.value}
                        type="button"
                        onClick={() => {
                          setActiveFilter(chip.value);
                          setLoading(true);
                        }}
                        className={`rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-primary/40 bg-primary-tint text-primary'
                            : 'border-border bg-surface text-text-secondary hover:text-text'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          <Card noPadding>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-right text-[14px]">
                <thead>
                  <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                    <th className="px-4 py-3">المستخدم</th>
                    <th className="px-4 py-3">الهاتف</th>
                    <th className="px-4 py-3">الدور</th>
                    <th className="px-4 py-3">الحالة</th>
                    <th className="px-4 py-3">تاريخ الإنشاء</th>
                    <th className="px-4 py-3 text-left">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {loading && users.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        جارٍ تحميل المستخدمين...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        لا توجد حسابات مطابقة للبحث.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="transition-colors hover:bg-surface/60">
                        <td className="px-4 py-3">
                          <div className="font-medium text-text">{u.fullName}</div>
                          <div className="text-[12px] text-text-secondary" dir="ltr">
                            <span className="block text-right">{u.email}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-text-secondary tabular-nums">
                          {u.phone || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={u.role?.name === 'ADMIN' ? 'info' : 'neutral'}>
                            {u.role?.name ?? '—'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={u.isActive ? 'success' : 'danger'}>
                            {u.isActive ? 'نشط' : 'موقوف'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-[12px] text-text-secondary tabular-nums">
                          {formatDateTime(u.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-left">
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(u)}
                              icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                            >
                              تعديل
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {roles.map((role) => {
            const perms = extractRolePermissions(role);
            return (
              <Card
                key={role.id}
                title={role.name}
                subtitle={role.description ?? undefined}
                action={
                  <Badge tone="info">
                    <ShieldCheck className="me-1 h-3.5 w-3.5" strokeWidth={1.75} />
                    {perms.length} صلاحية
                  </Badge>
                }
              >
                <div className="flex flex-wrap gap-1.5" dir="ltr">
                  {perms.length > 0 ? (
                    perms.map((code) => (
                      <span
                        key={code}
                        className="rounded-lg border border-border bg-surface px-2.5 py-1 text-[12px] font-medium text-text-secondary"
                      >
                        {code}
                      </span>
                    ))
                  ) : (
                    <span className="text-[13px] text-text-secondary">لا توجد صلاحيات مرفقة</span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إضافة مستخدم جديد"
        subtitle="تعيين بيانات الدخول والدور الوظيفي للموظف"
      >
        <form onSubmit={handleCreateUser} className="space-y-4" noValidate>
          {createApiError && <Alert tone="error" message={createApiError} />}

          <Input
            label="الاسم الكامل"
            value={createForm.fullName}
            onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
            error={createErrors.fullName}
          />

          <Input
            label="البريد الإلكتروني"
            type="email"
            dir="ltr"
            placeholder="operator@waseel.local"
            value={createForm.email}
            onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
            error={createErrors.email}
            className="text-left"
          />

          <Input
            label="الهاتف (اختياري)"
            dir="ltr"
            value={createForm.phone}
            onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
            error={createErrors.phone}
            className="text-left"
          />

          <Input
            label="كلمة المرور"
            type="password"
            dir="ltr"
            placeholder="8 أحرف على الأقل"
            value={createForm.password}
            onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
            error={createErrors.password}
            className="text-left"
          />

          <Select
            label="الدور الوظيفي"
            value={createForm.roleId}
            onChange={(e) => setCreateForm((f) => ({ ...f, roleId: e.target.value }))}
            error={createErrors.roleId}
          >
            <option value="">اختر الدور</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={creating}>
              إنشاء الحساب
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={editingUser ? `تعديل الحساب: ${editingUser.fullName}` : 'تعديل مستخدم'}
        subtitle={editingUser?.email}
      >
        <form onSubmit={handleUpdateUser} className="space-y-4" noValidate>
          {editApiError && <Alert tone="error" message={editApiError} />}

          <Input
            label="الاسم الكامل"
            value={editForm.fullName}
            onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
            error={editErrors.fullName}
          />

          <Input
            label="الهاتف"
            dir="ltr"
            value={editForm.phone}
            onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
            error={editErrors.phone}
            className="text-left"
          />

          <Select
            label="الدور الوظيفي"
            value={editForm.roleId}
            onChange={(e) => setEditForm((f) => ({ ...f, roleId: e.target.value }))}
            error={editErrors.roleId}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>

          <Input
            label="كلمة مرور جديدة (اختياري)"
            type="password"
            dir="ltr"
            placeholder="اتركها فارغة للإبقاء على الحالية"
            value={editForm.password}
            onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
            error={editErrors.password}
            className="text-left"
          />

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-3 cursor-pointer">
            <div>
              <div className="text-[14px] font-medium text-text">الحساب نشط</div>
              <div className="text-[12px] text-text-secondary">
                تعطيل الحساب يمنع المستخدم من تسجيل الدخول أو تجديد الجلسة
              </div>
            </div>
            <input
              type="checkbox"
              checked={editForm.isActive}
              onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setEditingUser(null)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={updating}>
              حفظ التعديلات
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}