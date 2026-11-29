/**
 * Hidden page /ui: every screen part from src/ui with made-up content, so the look can be
 * checked at phone and computer width in one place (REDESIGN-PLAN.md P1). Not in any menu.
 * Nothing here reads or writes data.
 */
import { useState } from 'react';
import { Plus, SlidersHorizontal, ArrowUpDown, MapPin, CalendarCheck, IndianRupee, Inbox, Download } from 'lucide-react';
import {
  PageTitle, BarAction, Card, SectionTitle, MoreLink, RecordCard, ListRow, StatTile, IconCircle,
  SearchBox, IconButton, Chips, Segment, Tabs, Field, inputClass, Button, ButtonLink, Badge, Empty, Sheet,
  type Tone,
} from '../ui';

export function UiGallery() {
  const [q, setQ] = useState('');
  const [chip, setChip] = useState<'all' | 'running' | 'done'>('all');
  const [seg, setSeg] = useState<'todo' | 'done'>('todo');
  const [tab, setTab] = useState<'overview' | 'money' | 'labour' | 'materials' | 'contractors'>('overview');
  const [sheet, setSheet] = useState(false);
  const tones: Tone[] = ['leaf', 'blue', 'amber', 'violet', 'coral', 'teal', 'grey'];

  return (
    <div className="space-y-6">
      <PageTitle
        title="Screen parts"
        subtitle="Every part, made-up content"
        actions={
          <>
            <BarAction icon={Download} label="Download" />
            <BarAction icon={Plus} label="Add site" />
          </>
        }
      />

      <section className="space-y-3">
        <SectionTitle title="Search, chips, segment" />
        <SearchBox value={q} onChange={setQ} placeholder="Search sites">
          <IconButton icon={SlidersHorizontal} label="Filter" />
          <IconButton icon={ArrowUpDown} label="Sort" active />
        </SearchBox>
        <Chips
          label="Status"
          value={chip}
          onChange={setChip}
          options={[
            { value: 'all', label: 'All', count: 12 },
            { value: 'running', label: 'Running', count: 3 },
            { value: 'done', label: 'Completed', count: 9 },
          ]}
        />
        <Segment
          value={seg}
          onChange={setSeg}
          options={[
            { value: 'todo', label: 'Not marked', count: 27 },
            { value: 'done', label: 'Marked', count: 15 },
          ]}
        />
      </section>

      <section>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'money', label: 'Money' },
            { value: 'labour', label: 'Labour' },
            { value: 'materials', label: 'Materials' },
            { value: 'contractors', label: 'Contractors', short: 'Contracts' },
          ]}
        />
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Cash in hand" value="₹1,20,000" note="received − paid out" to="/ui" />
        <StatTile label="Received" value="₹4,50,000" icon={IndianRupee} tone="leaf" />
        <StatTile label="Still to pay" value="₹82,300" icon={CalendarCheck} tone="amber" />
        <StatTile label="Long figure" value="₹12,34,56,789" note="wraps, never pushes the page sideways" />
      </section>

      <section className="space-y-3">
        <SectionTitle title="Record cards" action={<MoreLink to="/ui">View full list</MoreLink>} />
        <RecordCard
          to="/ui"
          title="Kottar Villa - a long site name that has to wrap onto two lines on a phone"
          sub="Murugan · started 4 Nov 2026"
          amount="₹12,40,000"
          amountSub="contract"
          badge={<Badge tone="green">Running</Badge>}
          action="Open site"
        />
        <RecordCard title="Cement 50 bags" sub="SRK Traders · 21 Nov" amount="₹19,500" badge={<Badge tone="amber">Part paid</Badge>} />
      </section>

      <section>
        <SectionTitle title="List rows" count={4} />
        <Card padded={false}>
          <ListRow to="/ui" title="Kumar" sub="Mason · 6 days" value="₹4,200" valueSub="unpaid" valueTone="bad" />
          <ListRow to="/ui" title="Anbu" sub="Helper · 5½ days" value="₹0" valueSub="paid" valueTone="good" />
          <ListRow leading={<IconCircle icon={MapPin} tone="blue" size="sm" />} title="With an icon" sub="and no link" value="₹1,000" />
          <ListRow onClick={() => setSheet(true)} title="Opens a sheet" sub="tap me" />
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle title="A form" />
          <div className="space-y-4">
            <Field label="Site name" hint="As the owner says it">
              <input className={inputClass} placeholder="Kottar Villa" />
            </Field>
            <Field label="Amount" error="Enter an amount above zero">
              <input className={inputClass} type="number" inputMode="decimal" />
            </Field>
            <Field label="Mode">
              <select className={inputClass}>
                <option>Cash</option>
                <option>UPI</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button>Save</Button>
              <Button variant="outline">Cancel</Button>
              <Button variant="text">Text</Button>
              <Button variant="danger">Delete</Button>
              <Button loading>Saving</Button>
              <ButtonLink to="/ui" variant="dark" icon={Plus}>Dark link</ButtonLink>
            </div>
          </div>
        </Card>
        <Card>
          <SectionTitle title="Badges, tones, empty" />
          <div className="flex flex-wrap gap-2">
            <Badge tone="green">Paid</Badge>
            <Badge tone="amber">Part paid</Badge>
            <Badge tone="red">Unpaid</Badge>
            <Badge tone="blue">Running</Badge>
            <Badge tone="violet">Contractor</Badge>
            <Badge>Completed</Badge>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {tones.map((t) => (
              <div key={t} className="flex flex-col items-center gap-1 text-xs text-muted">
                <IconCircle icon={MapPin} tone={t} />
                {t}
              </div>
            ))}
          </div>
          <Empty icon={Inbox} title="No payments yet">Payments recorded for this site appear here.</Empty>
          <Button variant="outline" onClick={() => setSheet(true)}>Open a sheet</Button>
        </Card>
      </section>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Record a payment"
        subtitle="Bottom sheet on a phone, a dialog on a computer"
        footer={
          <>
            <Button variant="outline" onClick={() => setSheet(false)}>Cancel</Button>
            <Button onClick={() => setSheet(false)}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Amount">
            <input className={inputClass} type="number" />
          </Field>
          <Field label="Note">
            <textarea className={inputClass} rows={3} />
          </Field>
        </div>
      </Sheet>
    </div>
  );
}
