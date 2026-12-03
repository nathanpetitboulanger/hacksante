import { useState } from 'react';
import { useImport } from '../api/hooks';
import { isAdminish, useSpace } from '../components/SpaceContext';
import { ErrorBox, Page } from '../components/ui';

export default function ImportPage() {
  const { space, spaceId } = useSpace();
  const imp = useImport(spaceId);
  const [profiles, setProfiles] = useState<File | null>(null);
  const [incidents, setIncidents] = useState<File | null>(null);
  const [mapping, setMapping] = useState<File | null>(null);

  if (!isAdminish(space))
    return (
      <Page title="Import" back="/team">
        <p className="muted">Réservé aux administrateur·rices.</p>
      </Page>
    );

  return (
    <Page title="Importer" back="/team">
      <p className="mb-4 muted">CSV, JSON ou XLSX. Un fichier de profils et un fichier de rapports (ou un classeur à 2 onglets).</p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData();
          if (profiles) f.append('profiles', profiles);
          if (incidents) f.append('incidents', incidents);
          if (mapping) f.append('mapping', mapping);
          imp.mutate(f);
        }}
      >
        <div>
          <label className="label" htmlFor="pf">
            Profils enfants
          </label>
          <input id="pf" type="file" accept=".csv,.json,.xlsx" className="input" onChange={(e) => setProfiles(e.target.files?.[0] ?? null)} />
        </div>
        <div>
          <label className="label" htmlFor="inc">
            Rapports d'incident
          </label>
          <input id="inc" type="file" accept=".csv,.json,.xlsx" className="input" onChange={(e) => setIncidents(e.target.files?.[0] ?? null)} />
        </div>
        <div>
          <label className="label" htmlFor="map">
            Correspondance des colonnes (facultatif, YAML/JSON)
          </label>
          <input id="map" type="file" accept=".yaml,.yml,.json" className="input" onChange={(e) => setMapping(e.target.files?.[0] ?? null)} />
        </div>
        <ErrorBox error={imp.error} />
        <button className="btn-primary w-full" disabled={imp.isPending || (!profiles && !incidents)}>
          {imp.isPending ? 'Import en cours…' : 'Importer'}
        </button>
      </form>
      {imp.data && (
        <section className="card mt-6">
          <h2 className="mb-2">Rapport d'import</h2>
          {typeof imp.data === 'object' && (
            <dl className="mb-3 grid grid-cols-2 gap-1 text-sm">
              {Object.entries(imp.data)
                .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="muted">{k}</dt>
                    <dd className="font-semibold">{String(v)}</dd>
                  </div>
                ))}
            </dl>
          )}
          <details>
            <summary className="cursor-pointer text-sm muted">Détails</summary>
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(imp.data, null, 2)}</pre>
          </details>
        </section>
      )}
    </Page>
  );
}
