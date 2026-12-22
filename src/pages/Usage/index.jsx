import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import InfoModal from '../../components/InfoModal';
import { getUsageReport, errorMessage, USAGE_PERIODS } from '../../services/usageService';

// App usage (global admins): who signs in, when they were last active, and what they do.
// Backend: services/usageReport.service.js (GET /api/v2/usage?days=).

const SERIES_COLOR = '#2563eb'; // blue-600, the app's accent; one series, so no legend
const GRID_COLOR = '#e5e7eb';   // gray-200
const AXIS_TEXT = '#6b7280';    // gray-500

const INSTRUCTIONS = [
  {
    heading: 'What is counted',
    items: [
      'Sign-ins: each successful login.',
      'Active: the person used the app that day while signed in. It counts days, not time spent.',
      'Key actions come from records the app already keeps: purchase requests raised, approval decisions (approve, reject, send for funding), leave requests and inventory changes.',
      'A leave request is credited to whoever filed it, e.g. HR filing a paper form for someone.',
    ],
  },
  {
    heading: 'Limits',
    items: [
      'Sign-ins and activity are kept for 90 days, then removed automatically.',
      'Sign-ins and activity are only known from the day tracking started. Key actions are counted from existing records, so they also cover earlier days.',
      'Some older records only store a person\'s name. When that name is shared by two people, or matches nobody, the action is counted in the totals but not credited to anyone.',
      'Staff without an app login are not listed.',
    ],
  },
  {
    heading: 'Who can see this',
    items: ['Only global admins can open this page.'],
  },
];

const PEOPLE_FILTERS = [
  { id: 'all', label: 'Everyone' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Not active' },
];

const SORTS = {
  recent: { label: 'Most recently active', compare: null }, // the server's order
  name: { label: 'Name', compare: (a, b) => a.name.localeCompare(b.name) },
  days: { label: 'Most days active', compare: (a, b) => b.activeDays - a.activeDays || a.name.localeCompare(b.name) },
  signIns: { label: 'Most sign-ins', compare: (a, b) => b.signIns - a.signIns || a.name.localeCompare(b.name) },
};

export const departmentLabel = (d) =>
  d ? String(d).replace(/_dep$/i, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'No department';
const roleLabel = (r) => (r ? String(r).replace(/_/g, ' ') : '');

// Days arrive as 'YYYY-MM-DD' (Nigerian calendar days): read them at noon UTC so no time zone shifts them
const dayDate = (day) => new Date(`${day}T12:00:00Z`);
const shortDay = (day) => dayDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDay = (day) => dayDate(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fullDate = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** "Today, 11:00", "Yesterday, 17:05", "3 days ago", or the date for older ones */
export function lastActiveLabel(value, now = new Date()) {
  if (!value) return 'Not yet';
  const at = new Date(value);
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const daysAgo = Math.round((startOf(now) - startOf(at)) / 86400000);
  const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (daysAgo <= 0) return `Today, ${time}`;
  if (daysAgo === 1) return `Yesterday, ${time}`;
  if (daysAgo < 7) return `${daysAgo} days ago`;
  return at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function StatTile({ label, value, hint, onClick, pressed }) {
  const body = (
    <>
      <span className="block text-sm text-gray-500">{label}</span>
      <span className="block text-2xl font-semibold text-gray-800 tabular-nums mt-1">{value}</span>
      {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </>
  );
  const box = 'rounded-xl border bg-white p-4 text-left';
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`${box} transition hover:border-blue-300 ${pressed ? 'border-blue-400' : 'border-gray-200'}`}
    >
      {body}
    </button>
  ) : (
    <div role="group" aria-label={label} className={`${box} border-gray-200`}>{body}</div>
  );
}

function DayTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-gray-800">{longDay(d.day)}</p>
      <p className="text-gray-600 tabular-nums">
        {d.activeUsers} {d.activeUsers === 1 ? 'person' : 'people'} active · {d.signIns} sign-in{d.signIns === 1 ? '' : 's'}
      </p>
    </div>
  );
}

function DailyChart({ daily, days }) {
  return (
    <section aria-labelledby="usage-daily" className="rounded-xl border border-gray-200 bg-white p-5">
      <h2 id="usage-daily" className="text-base font-semibold text-gray-800">People active each day</h2>
      <div className="h-60 mt-4" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID_COLOR} />
            <XAxis
              dataKey="day"
              tickFormatter={shortDay}
              minTickGap={16}
              tickLine={false}
              axisLine={{ stroke: GRID_COLOR }}
              tick={{ fill: AXIS_TEXT, fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              width={32}
              tickLine={false}
              axisLine={false}
              tick={{ fill: AXIS_TEXT, fontSize: 12 }}
            />
            <Tooltip content={<DayTooltip />} cursor={{ stroke: '#9ca3af', strokeWidth: 1 }} />
            <Area
              type="linear"
              dataKey="activeUsers"
              stroke={SERIES_COLOR}
              strokeWidth={2}
              fill={SERIES_COLOR}
              fillOpacity={0.1}
              dot={days <= 7 ? { r: 4, fill: SERIES_COLOR, stroke: '#fff', strokeWidth: 2 } : false}
              activeDot={{ r: 5, fill: SERIES_COLOR, stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-blue-700">Show as a table</summary>
        <div className="mt-2 max-h-72 overflow-y-auto">
          <table className="w-full text-sm" aria-label="People active each day">
            <thead>
              <tr className="text-left text-gray-500">
                <th className="py-1 pr-4 font-medium">Day</th>
                <th className="py-1 pr-4 font-medium text-right">People active</th>
                <th className="py-1 font-medium text-right">Sign-ins</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.day} className="border-t border-gray-100">
                  <td className="py-1 pr-4 text-gray-700">{longDay(d.day)}</td>
                  <td className="py-1 pr-4 text-right tabular-nums">{d.activeUsers}</td>
                  <td className="py-1 text-right tabular-nums">{d.signIns}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

const ACTION_COLUMNS = [
  { key: 'ordersRaised', label: 'Requests' },
  { key: 'approvalDecisions', label: 'Approvals' },
  { key: 'leaveRequests', label: 'Leave' },
  { key: 'inventoryChanges', label: 'Inventory' },
];

const th = 'px-3 py-2 font-medium whitespace-nowrap';
const num = 'px-3 py-2 text-right tabular-nums';

function DepartmentsTable({ departments }) {
  return (
    <section aria-labelledby="usage-departments" className="rounded-xl border border-gray-200 bg-white">
      <h2 id="usage-departments" className="px-5 pt-5 text-base font-semibold text-gray-800">By department</h2>
      <div className="overflow-x-auto mt-3">
        <table className="w-full text-sm" aria-label="Usage by department">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className={th}>Department</th>
              <th className={`${th} text-right`}>People</th>
              <th className={`${th} text-right`}>Active today</th>
              <th className={`${th} text-right`}>Active in period</th>
              <th className={`${th} text-right`}>Sign-ins</th>
              {ACTION_COLUMNS.map((c) => <th key={c.key} className={`${th} text-right`}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {departments.map((d) => (
              <tr key={d.department || 'none'} className="border-t border-gray-100">
                <td className="px-3 py-2 text-gray-800">{departmentLabel(d.department)}</td>
                <td className={num}>{d.people}</td>
                <td className={num}>{d.activeToday}</td>
                <td className={num}>{d.activeInPeriod} of {d.people}</td>
                <td className={num}>{d.signIns}</td>
                {ACTION_COLUMNS.map((c) => <td key={c.key} className={num}>{d[c.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PeopleTable({ people, filter, setFilter, tableRef }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = people.filter((p) => {
      if (filter === 'active' && p.activeDays === 0) return false;
      if (filter === 'inactive' && p.activeDays > 0) return false;
      if (!q) return true;
      return [p.name, p.email, p.role, departmentLabel(p.department)].some((v) => String(v || '').toLowerCase().includes(q));
    });
    const { compare } = SORTS[sort];
    return compare ? [...list].sort(compare) : list;
  }, [people, filter, search, sort]);

  return (
    <section ref={tableRef} aria-labelledby="usage-people" className="rounded-xl border border-gray-200 bg-white">
      <div className="px-5 pt-5 flex flex-wrap items-center gap-3">
        <h2 id="usage-people" className="text-base font-semibold text-gray-800 mr-auto">People</h2>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, role or department"
          aria-label="Search people"
          className="w-full sm:w-72 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-400 focus:outline-none"
        />
        <div className="flex rounded-md border border-gray-300 overflow-hidden" role="group" aria-label="Show">
          {PEOPLE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 text-sm ${filter === f.id ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Sort people"
          className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
        >
          {Object.entries(SORTS).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}
        </select>
      </div>
      <p className="px-5 mt-2 text-xs text-gray-500">Showing {shown.length} of {people.length}</p>
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-sm" aria-label="Usage by person">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Department</th>
              <th className={th}>Last active</th>
              <th className={`${th} text-right`}>Days active</th>
              <th className={`${th} text-right`}>Sign-ins</th>
              {ACTION_COLUMNS.map((c) => <th key={c.key} className={`${th} text-right`}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.userId} className="border-t border-gray-100">
                <td className="px-3 py-2">
                  <span className="block text-gray-800">{p.name}</span>
                  <span className="block text-xs text-gray-500">{roleLabel(p.role)}{p.email ? ` · ${p.email}` : ''}</span>
                </td>
                <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{departmentLabel(p.department)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-gray-700" title={p.lastActiveAt ? fullDate(p.lastActiveAt) : undefined}>
                  {lastActiveLabel(p.lastActiveAt)}
                </td>
                <td className={num}>{p.activeDays}</td>
                <td className={num}>{p.signIns}</td>
                {ACTION_COLUMNS.map((c) => <td key={c.key} className={num}>{p[c.key]}</td>)}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={5 + ACTION_COLUMNS.length} className="px-3 py-6 text-center text-gray-500">Nobody matches.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Explains when tracking started, if that affects the period shown */
function TrackingNote({ report }) {
  const { trackingSince, period } = report;
  if (!trackingSince) {
    return (
      <p className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">
        Sign-in and activity tracking has just started: those figures fill in as people use the app.
        Key actions (requests, approvals, leave, inventory) come from existing records and already show.
      </p>
    );
  }
  const since = new Date(trackingSince);
  if (since <= dayDate(period.from)) return null;
  return (
    <p className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">
      Sign-ins and activity have been recorded since {since.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
      Earlier days in this period show none; key actions are counted for the whole period.
    </p>
  );
}

export default function UsagePage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [peopleFilter, setPeopleFilter] = useState('all');
  const peopleRef = useRef(null);

  useEffect(() => {
    let current = true; // ignore a slower answer for a period that is no longer selected
    setLoading(true);
    setError('');
    getUsageReport(days)
      .then((data) => { if (current) setReport(data); })
      .catch((err) => { if (current) setError(errorMessage(err, 'Could not load app usage')); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [days]);

  const showInactive = () => {
    setPeopleFilter('inactive');
    peopleRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const s = report?.summary;
  const pct = (n) => (s?.appUsers ? `${Math.round((n / s.appUsers) * 100)}% of ${s.appUsers} people` : '');
  const unattributed = report?.unattributed || {};

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 mt-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">App usage</h1>
          <p className="text-sm text-gray-500 mt-1">Who is using the app, how often, and what they do</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-gray-300 overflow-hidden" role="group" aria-label="Period">
            {USAGE_PERIODS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 text-sm ${days === d ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                {d} days
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            className="flex-shrink-0 w-8 h-8 rounded-full border-2 border-blue-300 text-blue-500 hover:bg-blue-50 hover:border-blue-400 transition flex items-center justify-center text-sm font-bold"
            aria-label="How app usage is counted"
          >
            i
          </button>
        </div>
      </div>

      {showInfo && <InfoModal title="How app usage is counted" sections={INSTRUCTIONS} onClose={() => setShowInfo(false)} />}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {loading && !report && !error && <p className="text-sm text-gray-500">Loading…</p>}

      {report && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <TrackingNote report={report} />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile label="Active today" value={s.activeToday} hint={pct(s.activeToday)} />
            <StatTile label={`Active in the last ${report.period.days} days`} value={s.activeInPeriod} hint={pct(s.activeInPeriod)} />
            <StatTile
              label={`Not active in the last ${report.period.days} days`}
              value={s.notActiveInPeriod}
              hint="Show who"
              onClick={showInactive}
              pressed={peopleFilter === 'inactive'}
            />
            <StatTile label="Sign-ins" value={s.signIns} />
          </div>

          <div>
            <h2 className="text-sm font-medium text-gray-500 mb-2">Key actions in the last {report.period.days} days</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatTile label="Purchase requests raised" value={s.ordersRaised} />
              <StatTile label="Approval decisions" value={s.approvalDecisions} />
              <StatTile label="Leave requests filed" value={s.leaveRequests} />
              <StatTile label="Inventory changes" value={s.inventoryChanges} />
            </div>
            {(unattributed.approvalDecisions > 0 || unattributed.inventoryChanges > 0) && (
              <p className="text-xs text-gray-500 mt-2">
                {[
                  unattributed.approvalDecisions > 0 && `${unattributed.approvalDecisions} approval decision(s)`,
                  unattributed.inventoryChanges > 0 && `${unattributed.inventoryChanges} inventory change(s)`,
                ].filter(Boolean).join(' and ')}{' '}
                are in these totals but not credited to anyone: the record only has a name that more than one person shares, or that matches nobody.
              </p>
            )}
          </div>

          <DailyChart daily={report.daily} days={report.period.days} />
          <DepartmentsTable departments={report.departments} />
          <PeopleTable people={report.people} filter={peopleFilter} setFilter={setPeopleFilter} tableRef={peopleRef} />
        </div>
      )}
    </div>
  );
}
