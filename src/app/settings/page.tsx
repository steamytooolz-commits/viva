import { getPublicSettings } from '@/lib/store';
import { PageHeader } from '@/components/ui';
import { SettingsForm } from '@/components/SettingsForm';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const settings = await getPublicSettings();
  return (
    <div>
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        subtitle="Connect an OpenAI-compatible API, list the models that will sit exams as candidates, and choose which model acts as the Chief AI Examiner, paper parser and report writer."
      />
      <SettingsForm initial={settings} />
    </div>
  );
}
