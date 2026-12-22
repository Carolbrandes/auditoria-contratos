import { formatDateBr } from '@/lib/dates';
import { TimelineResponse } from '@/lib/types';

export function Timeline({ timeline }: { timeline: TimelineResponse }) {
  return (
    <section className="border border-rule bg-panel/80 p-5" aria-labelledby="timeline-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="timeline-title" className="font-display text-2xl">
          Timeline jurídica
        </h2>
        <p className="font-mono text-xs">
          competência{' '}
          <time dateTime={timeline.dataCompetencia}>{formatDateBr(timeline.dataCompetencia)}</time>
        </p>
      </div>
      {timeline.versaoAtiva ? (
        <p className="mt-2 text-sm">
          Versão ativa na competência:{' '}
          <strong>
            v{timeline.versaoAtiva.nrVersao} ({formatDateBr(timeline.versaoAtiva.inicio)} →{' '}
            {timeline.versaoAtiva.fim ? formatDateBr(timeline.versaoAtiva.fim) : 'vigente'})
          </strong>
        </p>
      ) : (
        <p className="mt-2 text-sm text-rust" role="status">
          Nenhuma versão vigente nesta competência.
        </p>
      )}

      <ol className="mt-4 flex flex-wrap gap-2" aria-label="Versões jurídicas">
        {timeline.versoes.map((versao) => (
          <li
            key={versao.nrVersao}
            aria-current={versao.ativaNaCompetencia ? 'true' : undefined}
            className={`border px-3 py-2 text-xs ${
              versao.ativaNaCompetencia ? 'border-volt bg-volt text-night' : 'border-rule bg-deep'
            }`}
          >
            v{versao.nrVersao} · {versao.status} · {formatDateBr(versao.inicio)} →{' '}
            {versao.fim ? formatDateBr(versao.fim) : 'aberto'}
            {versao.ativaNaCompetencia ? ' · ativa' : ''}
          </li>
        ))}
      </ol>

      <ol className="timeline-rail mt-6 space-y-4 pl-8">
        {timeline.eventos.map((evento, index) => (
          <li key={`${evento.tipo}-${evento.data}-${index}`} className="relative">
            <span
              className="absolute -left-[1.55rem] top-1 h-3 w-3 rounded-full border border-ink bg-paper"
              aria-hidden="true"
            />
            <p className="font-mono text-xs text-ink/60">
              <time dateTime={evento.data}>{formatDateBr(evento.data)}</time>
            </p>
            <p className="text-sm font-medium">{evento.titulo}</p>
            <p className="text-sm text-ink/70">{evento.detalhe}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
