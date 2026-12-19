import React, { useEffect, useRef, useState } from 'react';
import { searchEligibleApprovers, errorMessage } from '../../services/approvalSettingsService';

/**
 * Search box that lists only people who already have approval rights (the server filters them).
 * `exclude` holds the ids already chosen; `onPick(person)` is called with the chosen person.
 */
export default function ApproverPicker({ onPick, exclude = [], label = 'Add an approver', placeholder = 'Search by name' }) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const people = await searchEligibleApprovers(term.trim());
        if (id === latest.current) setResults(people || []);
      } catch (err) {
        if (id === latest.current) setError(errorMessage(err, 'Could not load approvers'));
      } finally {
        if (id === latest.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);

  const shown = results.filter((p) => !exclude.includes(p._id));

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide">
        {label}
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={placeholder}
          className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal normal-case tracking-normal focus:border-blue-500 focus:ring-blue-500"
        />
      </label>
      <p className="text-xs text-gray-500">Only people with approval rights are listed.</p>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <ul aria-label="Matching approvers" className="max-h-48 overflow-y-auto divide-y divide-gray-100 rounded-lg border border-gray-200">
        {loading && !shown.length && <li className="px-3 py-2 text-sm text-gray-400">Searching…</li>}
        {!loading && !shown.length && <li className="px-3 py-2 text-sm text-gray-400">No one found</li>}
        {shown.map((p) => (
          <li key={p._id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <span>
              <span className="font-medium text-gray-800">{p.name}</span>
              <span className="text-gray-500"> · {p.role}</span>
              {p.onLeave && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">On leave</span>}
            </span>
            <button
              type="button"
              onClick={() => onPick(p)}
              aria-label={`Add ${p.name}`}
              className="rounded-md border border-blue-200 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
            >
              Add
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
