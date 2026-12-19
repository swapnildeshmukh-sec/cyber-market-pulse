import type { DataBundle } from '../types';
import { addedLabel, isTracked } from '../lib/analytics';
import { fmtDate, fmtDateLong } from '../lib/format';
import { PageHeader, Panel } from '../components/ui';

export function About({ data }: { data: DataBundle }) {
  const { meta, segments } = data;
  const library = data.reports.filter((r) => r.library).length;
  const listed = data.deals.filter(isTracked);
  const talks = data.deals.length - listed.length;
  const nonSecurity = listed.filter((d) => !d.securityTarget).length;
  const editions = data.changelog;
  const asOf = fmtDateLong(meta.dataAsOf);
  const asOfDay = asOf.replace(/ \d{4}$/, '');

  return (
    <div className="page page--narrow">
      <PageHeader eyebrow="About" title="How this pulse is built, and how far to trust it.">
        <p>An investor's reading desk for the cybersecurity market — a curated snapshot, with every figure traceable to a source.</p>
      </PageHeader>

      <Panel title="What is tracked">
        <dl className="about-list">
          <div>
            <dt>Deals</dt>
            <dd>
              {listed.length} notable transactions announced since {fmtDateLong(meta.windowStart)}; this edition runs through{' '}
              {asOf}. They are strategic acquisitions, private-equity buyouts, mergers, venture or growth rounds, and IPOs
              {talks > 0 && <>, plus {talks} {talks === 1 ? 'sale' : 'sales'} only reported to be in talks</>}
              {nonSecurity > 0 && <>; {nonSecurity} of them have targets whose main business is not cybersecurity</>}. This is
              a curated set, not a census of the market — treat it as a reliable read on direction, not on market size.
            </dd>
          </div>
          <div>
            <dt>Market map</dt>
            <dd>
              {meta.counts.vendors} notable vendors across {meta.counts.segments} segments in five layers, each with its ownership
              as of {asOf}: public, private, PE-owned, acquired, or sale pending — agreed and announced, but not yet reported as
              closed. One vendor appears once, under its primary segment. “Moved in the last 90 days” shows the vendors whose sale
              was agreed or completed in the 90 days before the as-of date.
            </dd>
          </div>
          <div>
            <dt>Reports</dt>
            <dd>
              {meta.counts.reports - library} market reports, investor essays, grant and funding calls, podcasts and newsletters
              published from an investing standpoint
              {library > 0 && <>, plus {library} Gartner documents indexed by title, date and analyst from a private library</>}.
              Summaries are short paraphrases; the source link is the authority.
            </dd>
          </div>
          <div>
            <dt>Voices</dt>
            <dd>
              {meta.counts.voices} people who publish regularly on the business of security, with their outlets and most recent
              pieces that could be verified.
            </dd>
          </div>
          <div>
            <dt>Events</dt>
            <dd>
              {meta.counts.events} security conferences, investor and vendor events, policy meetings and community meetups
              {meta.eventsArea ? ` in and around ${meta.eventsArea}` : ''}, each with its date, place and ticket terms as
              the organiser's page states them. Past events are hidden.
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel title="How the numbers are computed">
        <dl className="about-list">
          <div>
            <dt>M&A</dt>
            <dd>
              Strategic acquisitions, PE buyouts and mergers. Venture rounds and IPOs are counted separately and never enter an M&amp;A
              figure, and neither do deals whose target is not a security company: they are listed with a flag. The disclosed-value
              figure is also shown without its largest single deal, because one deal can move it sharply.
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              A deal is marked closed only where a completion was reported or the acquired company's own website now points to the
              buyer. Everything else stays announced — which can simply mean
              no completion report was found — and both count the same way in every total. A sale that is only reported to be under
              discussion — nothing signed, nothing announced — is listed as “reported talks” and counted in no figure. A deal can
              be closed on the date shown when the first report already said it had completed.
            </dd>
          </div>
          <div>
            <dt>Value</dt>
            <dd>
              Only deal values that were disclosed are summed, and each is counted once. Undisclosed deals are never estimated,
              so “disclosed value” is a floor, not a total. Medians are taken over disclosed values only. Each price shows how it is
              known: “reported” means it comes from press reports or sources rather than the companies; “up to” is a maximum that
              includes earnouts or other contingent amounts. A price-to-ARR or price-to-revenue multiple is shown only where a
              cited page states both the price and the target's own ARR or revenue.
            </dd>
          </div>
          <div>
            <dt>Timing</dt>
            <dd>
              A deal counts in the quarter it was announced. The quarter in progress is drawn lighter on charts. Year-on-year
              comparisons use identical windows — 1 January through {asOfDay} of each year.
            </dd>
          </div>
          <div>
            <dt>Segments</dt>
            <dd>Each deal is filed under the target's primary market segment. The segment list: {segments.map((s) => s.name).join('; ')}.</dd>
          </div>
          <div>
            <dt>Signals</dt>
            <dd>Every headline on the Pulse page is calculated from the loaded deals. If the data changes, the signals change with it.</dd>
          </div>
        </dl>
      </Panel>

      <Panel title="Sourcing and confidence">
        <ul className="about-bullets">
          <li>Every deal, vendor, voice and event links to the page that supports it. Open the source before you cite a figure.</li>
          <li>
            Where a second, independent page that states a deal was found, the row links to it as well. Prices that are reported
            rather than stated by the companies are tagged, never blended in silently.
          </li>
          <li>A vendor's ownership can change the day after the as-of date. Check for news before relying on a status.</li>
          <li>
            Vendor counts per segment are a sample of notable players, not the full population, so cross-segment vendor
            comparisons are indicative only.
          </li>
          <li>
            Event dates, places, prices and deadlines are as each organiser's pages stated them on{' '}
            {fmtDate(meta.eventsAsOf ?? meta.dataAsOf)}: the event
            page, its registration page, or the organiser's announcements page where no event page exists yet. An edition that
            has not opened registration may still show the previous edition's prices. Conferences move and community
            listings close early, so check the page before you book. What counts as upcoming is judged against the day you
            open the site.
          </li>
        </ul>
      </Panel>

      <Panel
        title="Editions"
        sub="What each update added"
        actions={
          <a className="text-link" href="digest.xml" target="_blank" rel="noopener noreferrer">
            RSS digest
          </a>
        }
      >
        <ol className="editions">
          {editions.map((edition) => (
            <li key={edition.date}>
              <h3 className="edition-date">
                <time dateTime={edition.date}>{fmtDate(edition.date)}</time> — {edition.title}
              </h3>
              {edition.summary && <p>{edition.summary}</p>}
              <p className="edition-counts">{addedLabel(edition.added)}</p>
              {edition.highlights.length > 0 && (
                <ul className="edition-list">
                  {edition.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
          {!editions.length && <li className="muted">Edition notes start with the next update.</li>}
        </ol>
      </Panel>

      <Panel title="Keeping it current">
        <p className="about-p">
          The site is a static app fed by plain JSON files. To refresh it, edit the files in <code>data-src/</code>, run{' '}
          <code>npm run data</code> to validate and rebuild them, then <code>npm run build</code> and redeploy. The build refuses to
          publish malformed entries, unknown segments, or a company that appears to have changed hands twice.{' '}
          <code>scripts/library-catalog.py</code> regenerates the Gartner catalog from the first page of each PDF. The full
          procedure, including hosting options, is in the project's <code>README.md</code>.
        </p>
      </Panel>

      <Panel title="Disclaimer" className="panel--quiet">
        <p className="about-p">
          Nothing here is investment advice or a recommendation to buy or sell any security. Company names and logos belong to
          their owners. Gartner documents are listed by title and publication date only; they remain licensed material and are not
          redistributed on this site.
        </p>
      </Panel>
    </div>
  );
}
