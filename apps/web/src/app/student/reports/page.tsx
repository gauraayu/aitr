'use client';
import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, PageHeader, Select, useToast } from '@/components/ui';
import { download, qs } from '@/lib/api';

/** Student's own consolidated report across all teachers and subjects (published results only). */
export default function Page() {
  const toast = useToast();
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const [period, setPeriod] = useState('monthly');
  const get = (format: string) => download(`/exam/my/report${qs({ period, from: period === 'monthly' ? `${month}-01` : undefined, format })}`, `my-report.${format}`).catch((e) => toast(e.message, 'error'));
  return (
    <div className="space-y-5">
      <PageHeader title="My Reports" subtitle="Download your consolidated performance report — every subject and teacher, from published results only." />
      <Card className="max-w-2xl">
        <CardHeader title="Consolidated performance report" icon={<FileText className="h-4 w-4" />} subtitle="Marks, academic and engagement grades, time per question, inactivity and teacher feedback" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Report period"><Select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="monthly">Monthly</option><option value="semester">Semester (last 6 months)</option></Select></Field>
          {period === 'monthly' && <Field label="Month"><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button onClick={() => get('pdf')} data-testid="my-report-pdf"><Download className="h-4 w-4" /> PDF</Button>
            <Button variant="outline" onClick={() => get('xlsx')}><Download className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={() => get('csv')}><Download className="h-4 w-4" /> CSV</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
