import { StatusBadge } from "@/components/status-badge";
import type { NarrativeTopic, SocialAttention } from "@/lib/domain/types";
import { compact, probability } from "@/lib/format";

export function NarrativePanel({ topics, social }: { topics: NarrativeTopic[]; social: SocialAttention | null }) {
  return (
    <div className="panel">
      <div className="panel-header"><div><span className="eyebrow">Narrative & attention</span><h2>Mechanisms, novelty, and crowding</h2></div><StatusBadge status="EXPERIMENTAL" /></div>
      <div className="callout"><strong>Research-only signal.</strong> These demonstration features have zero baseline trading weight. Tone is not treated as direction because revenue and margin implications can diverge.</div>
      <div className="topic-list" style={{ marginTop: 14 }}>
        {topics.map((topic) => (
          <article className="topic" key={topic.topic}>
            <div className="topic-title"><h3>{topic.topic}</h3><span className={topic.tone >= 0 ? "tone-positive mono" : "tone-negative mono"}>tone {topic.tone.toFixed(2)}</span></div>
            <p>{topic.financialMechanism}</p>
            <div className="topic-tags"><span className="tag">strength {probability(topic.strength)}</span><span className="tag">novelty {probability(topic.novelty)}</span><span className="tag">attention {probability(topic.attentionAcceleration)}</span><span className="tag">credibility {probability(topic.sourceCredibility)}</span><span className="tag">revenue {topic.revenueImplication}</span><span className="tag">margin {topic.marginImplication}</span><span className="tag">crowding {probability(topic.crowding)}</span></div>
          </article>
        ))}
      </div>
      <div className="section-heading" style={{ marginTop: 12 }}><h2>Social attention snapshot</h2><StatusBadge status={social?.status ?? "MISSING"} /></div>
      {social ? <dl className="detail-list"><div className="detail-row"><dt>Mentions / unique authors</dt><dd className="mono">{compact(social.mentionVolume)} / {compact(social.uniqueAuthors)}</dd></div><div className="detail-row"><dt>30-day z-score / velocity</dt><dd className="mono">{social.mentionZScore30d?.toFixed(1)}σ / {probability(social.mentionVelocityChange)}</dd></div><div className="detail-row"><dt>Bullish balance / credibility</dt><dd className="mono">{probability(social.bullishBalance)} / {probability(social.sourceCredibility)}</dd></div><div className="detail-row"><dt>Repost / spam concentration</dt><dd className="mono">{probability(social.repostConcentration)} / {probability(social.spamConcentration)}</dd></div></dl> : <div className="empty-state"><strong>Social data missing</strong>No compliant provider observation was available before the cutoff.</div>}
    </div>
  );
}
