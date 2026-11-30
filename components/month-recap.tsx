"use client"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import type { DemoData } from "@/lib/types"
import { fmtMinutes, monthLabel, monthName, monthRecap, shiftMonth, type MonthRecap } from "@/lib/month-recap"
import { BodyMap } from "@/components/body-map"
import { HexMedal } from "@/components/medal"
import { Modal } from "@/components/ui"
import { ArrowLeft, ChevronRight, Share2 } from "@/components/icons"
import { useToast } from "@/components/providers"
import { volumeLevels } from "@/lib/volume"
import { MONTH_TEMPLATE, drawMonthStory, formatKg, formatNumber, loadStoryFonts, monthStoryAlt, renderMonthStory, shareStoryPng, type MonthStoryData } from "@/lib/story-card"

const signed = (n: number, unit = "") => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${formatNumber(Math.abs(n))}${unit}`

function storyData(r: MonthRecap): MonthStoryData {
  return {
    monthName: monthName(r.month),
    year: r.month.slice(0, 4),
    workouts: r.workouts,
    days: r.days,
    minutes: r.minutes,
    volumeKg: r.volumeKg,
    weeks: r.weeks.map((w) => w.count),
    records: r.records.length,
    medals: r.medals.length,
    levels: volumeLevels(r.muscles),
  }
}

function ShareMonth({ open, onClose, data }: { open: boolean; onClose: () => void; data: MonthStoryData }) {
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  useEffect(() => {
    if (!open) return
    let alive = true
    let url: string | null = null
    void (async () => {
      await loadStoryFonts()
      if (!alive) return
      const c = document.createElement("canvas")
      drawMonthStory(c, data)
      c.toBlob((b) => {
        if (!alive || !b) return
        url = URL.createObjectURL(b)
        setPreview(url)
      }, "image/png")
    })()
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [open, data])
  async function share() {
    setBusy(true)
    try {
      const blob = await renderMonthStory(data)
      if (!blob) throw new Error("png")
      if ((await shareStoryPng(blob, "mes")) === "downloaded") toast("Imagem salva. Publique nos stories pelo app do Instagram.", "success")
    } catch {
      toast("Não foi possível gerar a imagem.", "error")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Compartilhar seu mês"
      description={`Modelo ${MONTH_TEMPLATE.name}: ${MONTH_TEMPLATE.hint.toLowerCase()}.`}
      footer={
        <button type="button" className="evo-student-primary-action !mt-0" onClick={() => void share()} disabled={busy} aria-busy={busy}>
          <Share2 size={18} aria-hidden /> {busy ? "Gerando imagem…" : "Compartilhar nos stories"}
        </button>
      }
    >
      <div className="story-sheet text-left">
        <div className="story-prev">
          {/* eslint-disable-next-line @next/next/no-img-element -- prévia gerada no canvas (blob) */}
          {preview ? <img src={preview} alt={monthStoryAlt(data)} width={1080} height={1920} /> : <div className="story-prev-ph" role="img" aria-label="Gerando prévia" />}
        </div>
      </div>
    </Modal>
  )
}

/** Resumo de um mês (aluno e Studio usam o mesmo). */
export function MonthRecapView({ d, studentId, month, backHref, backLabel, share = true }: { d: DemoData; studentId: string; month: string; backHref: string; backLabel: string; share?: boolean }) {
  const r = useMemo(() => monthRecap(d, studentId, month), [d, studentId, month])
  const story = useMemo(() => storyData(r), [r])
  const [sharing, setSharing] = useState(false)
  const max = Math.max(1, ...r.weeks.map((w) => w.count))
  const top = r.muscles.slice(0, 4)

  return (
    <div className="fade-in">
      <Link href={backHref} className="btn btn-ghost btn-sm -ml-3 mb-3">
        <ArrowLeft size={16} aria-hidden /> {backLabel}
      </Link>
      <header className="evo-mr-hero">
        <span className="evo-mr-aura" aria-hidden />
        <p className="evo-mr-kicker">Resumo do mês · {month.slice(0, 4)}</p>
        <h1 className="evo-mr-title">{monthName(month)}</h1>
        {r.workouts > 0 && <p className="evo-mr-sub">em evolução</p>}
      </header>

      {r.workouts === 0 ? (
        <p className="card mt-4 p-5 text-muted">Nenhum treino concluído em {monthLabel(month).toLowerCase()}.</p>
      ) : (
        <>
          <dl className="evo-mr-stats mt-4">
            {[
              ["Treinos", String(r.workouts)],
              ["Dias treinados", String(r.days)],
              ["Tempo total", fmtMinutes(r.minutes)],
              ["Séries", formatNumber(r.sets)],
              ["Volume", r.volumeKg ? formatKg(r.volumeKg, true) : "—"],
            ].map(([l, v]) => (
              <div key={l} className="card">
                <dt>{l}</dt>
                <dd className="tabular">{v}</dd>
              </div>
            ))}
          </dl>

          {r.vsPrevious && (
            <p className="evo-mr-vs mt-3">
              Em relação a {monthName(shiftMonth(month, -1)).toLowerCase()}: <b className="tabular">{signed(r.vsPrevious.workouts)}</b> {Math.abs(r.vsPrevious.workouts) === 1 ? "treino" : "treinos"} · <b className="tabular">{signed(r.vsPrevious.volumeKg, " kg")}</b> de volume
            </p>
          )}

          <section className="card evo-mr-sec mt-4" aria-labelledby="mr-freq">
            <h2 id="mr-freq" className="evo-mr-h">Treinos por semana</h2>
            <ol className="evo-mr-bars">
              {r.weeks.map((w) => (
                <li key={w.label} aria-label={`Dias ${w.label}: ${w.count} ${w.count === 1 ? "treino" : "treinos"}`}>
                  <span className="evo-mr-n tabular" aria-hidden>{w.count}</span>
                  <span className="evo-mr-bar" style={{ height: `${8 + (w.count / max) * 64}px` }} data-on={w.count > 0} aria-hidden />
                  <span className="evo-mr-wk" aria-hidden>{w.label}</span>
                </li>
              ))}
            </ol>
          </section>

          {r.muscles.length > 0 && (
            <section className="card evo-mr-sec mt-4" aria-labelledby="mr-musc">
              <h2 id="mr-musc" className="evo-mr-h">Músculos mais trabalhados</h2>
              <BodyMap levels={volumeLevels(r.muscles)} compact />
              <p className="mt-2 text-sm text-muted">{top.map((m) => `${m.muscle} (${formatNumber(Math.round(m.sets * 10) / 10)} séries)`).join(" · ")}</p>
            </section>
          )}

          {r.records.length > 0 && (
            <section className="card evo-mr-sec mt-4" aria-labelledby="mr-rec">
              <h2 id="mr-rec" className="evo-mr-h">Recordes do mês</h2>
              <ul className="evo-mr-list">
                {r.records.slice(0, 5).map((x) => (
                  <li key={x.exerciseId}>
                    <span className="min-w-0 flex-1 truncate">{x.exerciseName}</span>
                    <b className="tabular">{formatKg(x.load)}</b>
                    <span className="evo-mr-gain tabular">+{formatKg(x.gain)}</span>
                  </li>
                ))}
              </ul>
              {r.records.length > 5 && <p className="mt-2 text-sm text-muted">e mais {r.records.length - 5} {r.records.length - 5 === 1 ? "recorde" : "recordes"} no mês</p>}
            </section>
          )}

          {r.medals.length > 0 && (
            <section className="card evo-mr-sec mt-4" aria-labelledby="mr-med">
              <h2 id="mr-med" className="evo-mr-h">Medalhas conquistadas</h2>
              <ul className="evo-mr-medals">
                {r.medals.map((m) => (
                  <li key={m.level}>
                    <HexMedal level={m.level} size={64} label={`Medalha ${m.title}`} />
                    <b>{m.title}</b>
                    <small>{m.rule}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {r.favorite && (
            <section className="card evo-mr-sec mt-4" aria-labelledby="mr-fav">
              <h2 id="mr-fav" className="evo-mr-h">Exercício favorito</h2>
              <p className="evo-mr-fav">{r.favorite.name}</p>
              <p className="text-sm text-muted">
                Em {r.favorite.sessions} {r.favorite.sessions === 1 ? "treino" : "treinos"} · {r.favorite.sets} séries
              </p>
            </section>
          )}

          {share && (
            <>
              <button type="button" className="evo-student-primary-action" onClick={() => setSharing(true)}>
                <Share2 size={18} aria-hidden /> Compartilhar
              </button>
              <ShareMonth open={sharing} onClose={() => setSharing(false)} data={story} />
            </>
          )}
        </>
      )}
    </div>
  )
}

/** Faixa fina que leva ao resumo (home do aluno). */
export function MonthRecapBanner({ month, href, onOpen }: { month: string; href: string; onOpen?: () => void }) {
  return (
    <Link href={href} className="evo-mr-banner" onClick={onOpen}>
      <span className="evo-mr-banner-aura" aria-hidden />
      <span className="min-w-0 flex-1">
        <b>{monthName(month)} em evolução</b>
        <span>Veja como foi seu mês</span>
      </span>
      <ChevronRight size={20} aria-hidden />
    </Link>
  )
}

/** Lista dos meses com treino (Perfil). */
export function MonthList({ months, hrefOf }: { months: string[]; hrefOf: (k: string) => string }) {
  if (!months.length) return <p className="mt-2 text-sm text-muted">Seu primeiro resumo aparece no início do mês que vem.</p>
  return (
    <ul className="evo-plan mt-3">
      {months.map((k) => (
        <li key={k}>
          <Link href={hrefOf(k)} className="evo-plan-row">
            <span className="min-w-0 flex-1 font-semibold">{monthLabel(k)}</span>
            <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
