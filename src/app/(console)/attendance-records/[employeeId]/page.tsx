import type { Metadata } from 'next';

import { EmployeeActivityView } from '@/features/attendance/components/EmployeeActivityView';

export const metadata: Metadata = { title: 'Employee activity — FaceTrack' };

export default async function EmployeeActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ employeeId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ employeeId }, query] = await Promise.all([params, searchParams]);
  const day = typeof query.day === 'string' ? query.day : undefined;
  return <EmployeeActivityView employeeId={employeeId} initialDay={day} />;
}
