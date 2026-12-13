'use client';
import { useState } from 'react';
import { Search, Upload } from 'lucide-react';
import { Button, Card, ErrorBox, Input, LoadingBlock, PageHeader, Select, Table, useToast } from '@/components/ui';
import { STUDENT_COLUMNS } from '@/components/AdminStudents';
import { useApi } from '@/lib/useApi';
import { api, qs } from '@/lib/api';

/** Admin Student Management — search, approve, reset password, edit, activate/deactivate, remove incorrect registration. */
export default function Page() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [f, setF] = useState({ course: '', branch: '', semester: '', section: '' });
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<any>(`/admin/students${qs({ q: q || undefined, status: status || undefined, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, limit: 25 })}`, [q, status, f, page]);
  const { data: master, reload: reloadMaster } = useApi<any>('/students/master-list');
  const upload = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    try { const r = await api.upload('/students/master-list', fd); toast(`Institution list saved: ${r.saved} students${r.errors?.length ? `, ${r.errors.length} rows skipped` : ''}`); reloadMaster(); } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <div className="space-y-4">
      <PageHeader title="Student Management" subtitle="One permanent account per enrollment number. Administrators can never see existing passwords." actions={
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-ink-line bg-white px-3 py-2 text-sm font-medium hover:bg-ink-bg">
          <Upload className="h-4 w-4" /> Upload institution student list
          <input type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} data-testid="master-upload" />
        </label>
      } />
      <Card className="p-4">
        <p className="text-xs text-ink-muted">Institution student list: <b>{master?.count ?? 0}</b> records. {master?.count ? 'New registrations whose enrollment number and details match are approved automatically; others wait for approval.' : 'Without a list, every self-registration waits for teacher or admin approval.'} Columns: Enrollment Number, Roll Number, Full Name, Course, Branch, Academic Year, Semester, Section.</p>
      </Card>
      <div className="flex flex-wrap gap-2">
        <div className="relative w-full sm:w-72"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-ink-muted" /><Input className="pl-8" placeholder="Search name, enrollment, roll no., email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} data-testid="student-search" /></div>
        <Select className="w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} data-testid="student-status"><option value="">All accounts</option><option value="pending">Pending approval</option><option value="inactive">Deactivated</option></Select>
        {(['course', 'branch', 'semester', 'section'] as const).map((k) => <Input key={k} className="w-28" placeholder={k[0].toUpperCase() + k.slice(1)} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setPage(1); }} />)}
      </div>
      <Card>
        {error ? <ErrorBox error={error} onRetry={reload} /> : loading && !data ? <LoadingBlock /> : (
          <>
            <Table compact rows={data?.items ?? []} rowKey={(u: any) => u._id} testId="student-table" cols={STUDENT_COLUMNS(reload)} />
            <div className="flex items-center justify-between border-t border-ink-line px-4 py-2 text-xs text-ink-muted">
              <span>{data?.total ?? 0} students</span>
              <span className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={page * 25 >= (data?.total ?? 0)} onClick={() => setPage(page + 1)}>Next</Button></span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
