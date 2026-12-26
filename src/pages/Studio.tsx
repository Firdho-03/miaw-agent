import { FileText, Presentation } from 'lucide-react';
import { PageHeader, Segmented } from '../components/ui';
import { useRouter } from '../lib/router';
import { useApp } from '../lib/store';
import { Documents } from './Documents';
import { Slides } from './Slides';

/** One studio for documents and slide decks, with a tab for each. */
export function Studio() {
  const { path, navigate } = useRouter();
  const { docs, decks } = useApp();
  const tab: 'documents' | 'slides' = path.startsWith('/slides') ? 'slides' : 'documents';

  return (
    <div className="page-enter studio-page">
      <PageHeader
        eyebrow="Documents & slides"
        title="Write it. Present it."
        subtitle="Make a document, turn notes into a slide deck, or import a file to keep editing. Both tools live together here."
      />

      <div className="studio-switch">
        <Segmented
          value={tab}
          onChange={(next) => navigate(next === 'slides' ? '/slides' : '/documents')}
          ariaLabel="Choose documents or slides"
          options={[
            { value: 'documents', label: `Documents (${docs.length})`, icon: <FileText size={15} /> },
            { value: 'slides', label: `Slides (${decks.length})`, icon: <Presentation size={15} /> },
          ]}
        />
      </div>

      {tab === 'documents' ? <Documents embedded /> : <Slides embedded />}
    </div>
  );
}
