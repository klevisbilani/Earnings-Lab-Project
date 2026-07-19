import { StatusBadge } from "@/components/status-badge";
import type { ManagementStatement, ManagementTheme } from "@/lib/domain/types";
import { dateTime, money, pct } from "@/lib/format";

function recurringThemes(statements: ManagementStatement[]) {
  const themes = new Map<string, { count: number; latest: ManagementTheme }>();
  [...statements].reverse().forEach((statement) => statement.themes.forEach((item) => {
    const current = themes.get(item.name);
    themes.set(item.name, { count: (current?.count ?? 0) + 1, latest: item });
  }));
  return [...themes.entries()]
    .map(([name, value]) => ({ name, ...value }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function ManagementProgressionPanel({ statements }: { statements: ManagementStatement[] }) {
  if (statements.length === 0) {
    return <section className="section">
      <div className="section-heading"><h2>Management progression</h2><StatusBadge status="MISSING" /></div>
      <div className="empty-state"><strong>No verified statement analysis</strong>Primary-source shareholder letters, earnings releases, or filings have not yet been ingested for this company.</div>
    </section>;
  }

  const recurring = recurringThemes(statements);
  return <section className="section">
    <div className="section-heading"><div><h2>Management progression</h2><p>Last {statements.length} published quarters · evidence-linked</p></div><StatusBadge status={statements[0].status} /></div>
    <div className="callout"><strong>Descriptive research only.</strong> These records summarize what management emphasized and how the stock subsequently traded. They carry zero forecast weight and do not establish what caused a price move.</div>

    <div className="management-summary">
      <div>
        <span className="eyebrow">Persistent market-focus candidates</span>
        <div className="management-theme-grid">
          {recurring.slice(0, 6).map((theme) => <div className="management-theme" key={theme.name}>
            <div><strong>{theme.name}</strong><span className="tag">{theme.count}/{statements.length} quarters</span></div>
            <p>{theme.latest.summary}</p>
            <span className={`trajectory trajectory-${theme.latest.trajectory.toLowerCase()}`}>{theme.latest.trajectory}</span>
          </div>)}
        </div>
      </div>
      <div className="panel management-latest-goals">
        <span className="eyebrow">Latest stated objectives · {statements[0].fiscalQuarter}</span>
        <ul>{statements[0].goals.map((goal) => <li key={goal.statement}><strong>{goal.horizon}</strong>{goal.statement}</li>)}</ul>
      </div>
    </div>

    <div className="management-timeline">
      {statements.map((statement) => <article className="management-quarter" key={statement.id}>
        <div className="management-quarter-meta">
          <span className="eyebrow">{statement.fiscalQuarter}</span>
          <strong>{dateTime(statement.publishedAt)}</strong>
          <span>{statement.releaseTiming === "AMC" ? "After market close" : "Before market open"}</span>
          <StatusBadge status={statement.status} />
        </div>
        <div className="management-quarter-body">
          <h3>{statement.headline}</h3>
          <div className="management-evidence-list">
            {statement.themes.map((theme) => <div className="management-evidence" key={theme.name}>
              <div><strong>{theme.name}</strong><span className={`trajectory trajectory-${theme.trajectory.toLowerCase()}`}>{theme.trajectory}</span></div>
              <p>{theme.evidence}</p>
              <small>{theme.financialMechanism}</small>
            </div>)}
          </div>
          <details>
            <summary>Goals and risks</summary>
            <div className="management-details-grid">
              <div><span className="eyebrow">Goals</span><ul>{statement.goals.map((goal) => <li key={goal.statement}><strong>{goal.horizon}:</strong> {goal.statement}<small>{goal.evidence}</small></li>)}</ul></div>
              <div><span className="eyebrow">Risks highlighted by analysis</span><ul>{statement.risks.map((risk) => <li key={risk}>{risk}</li>)}</ul></div>
            </div>
          </details>
          <div className="management-source"><span>{statement.analysisMethod.replaceAll("_", " ")} · retrieved {dateTime(statement.retrievedAt)}</span><a href={statement.sourceUrl} target="_blank" rel="noreferrer">Open official shareholder letter ↗</a></div>
        </div>
        <div className="management-reaction">
          <span className="eyebrow">Subsequent market path</span>
          <dl>
            <div><dt>Prior close</dt><dd>{money(statement.reaction.previousClose)}</dd></div>
            <div><dt>After hours</dt><dd className="missing">MISSING</dd></div>
            <div><dt>Next open</dt><dd className="missing">MISSING</dd></div>
            <div><dt>Next close</dt><dd className={(statement.reaction.nextCloseReturn ?? 0) >= 0 ? "tone-positive" : "tone-negative"}>{pct(statement.reaction.nextCloseReturn)}</dd></div>
            <div><dt>Five sessions</dt><dd className={(statement.reaction.fiveSessionReturn ?? 0) >= 0 ? "tone-positive" : "tone-negative"}>{pct(statement.reaction.fiveSessionReturn)}</dd></div>
          </dl>
          <div><StatusBadge status={statement.reaction.status} /> <span className="cell-sub">{statement.reaction.provider ?? "No provider history"}</span></div>
        </div>
      </article>)}
    </div>
  </section>;
}
