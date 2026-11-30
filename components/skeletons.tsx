/**
 * Esqueletos no formato exato das telas (cards nas mesmas posições).
 * Aparecem só depois de 300ms (.sk-delay), então carregamentos rápidos não piscam;
 * o conteúdo real entra com .fade-in (200ms), fazendo o crossfade.
 */
const B = ({ className = "" }: { className?: string }) => <div className={`skeleton ${className}`} />

function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="sk-delay">
      {children}
    </div>
  )
}

export function StudentHomeSkeleton() {
  return (
    <Frame label="Carregando seus treinos">
      <B className="h-9 w-56" />
      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex gap-[0.35rem]">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="grid justify-items-center gap-1">
              <B className="h-[25px] w-[22px] rounded-md" />
              <B className="h-2.5 w-5 rounded" />
            </div>
          ))}
        </div>
        <div className="grid justify-items-end gap-1">
          <B className="h-6 w-10" />
          <B className="h-3 w-16 rounded" />
        </div>
      </div>
      <div className="mt-4 grid gap-3">
        <B className="sk-card h-[125px]" />
        <B className="sk-card h-[185px]" />
      </div>
      <B className="sk-card mt-4 h-[190px]" />
      <B className="mb-2 mt-6 h-4 w-32 rounded" />
      <B className="sk-card h-[70px]" />
    </Frame>
  )
}

export function WorkoutSkeleton() {
  return (
    <Frame label="Carregando treino">
      <div className="flex items-center justify-between gap-3">
        <B className="size-11 rounded-full" />
        <B className="h-5 w-40 rounded" />
        <B className="h-11 w-[86px] rounded-full" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 pr-16">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-1.5">
            <B className="h-3 w-14 rounded" />
            <B className="h-5 w-12 rounded" />
          </div>
        ))}
      </div>
      <B className="mt-4 h-1 w-full rounded-full" />
      <div className="mt-6 flex items-center gap-3">
        <B className="size-12 rounded-full" />
        <B className="h-5 flex-1 rounded" />
      </div>
      <B className="mt-4 h-4 w-36 rounded" />
      <div className="mt-4 grid gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid grid-cols-[44px_repeat(3,minmax(0,1fr))] items-center gap-2 px-1">
            <B className="mx-auto size-7 rounded-full" />
            <B className="h-10 rounded-full" />
            <B className="h-10 rounded-full" />
            <B className="h-10 rounded-full" />
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <B className="size-12 rounded-full" />
            <B className="h-4 flex-1 rounded" />
          </div>
        ))}
      </div>
    </Frame>
  )
}

export function StudioSkeleton() {
  return (
    <Frame label="Carregando painel">
      <B className="h-4 w-40 rounded" />
      <B className="mt-2 h-9 w-48" />
      <B className="mt-2 h-4 w-full max-w-md rounded" />
      <div className="mt-4 flex gap-3">
        <B className="h-11 w-36 rounded-full" />
        <B className="h-11 w-36" />
      </div>
      <B className="sk-card mt-6 h-[420px]" />
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <B className="sk-card h-28" />
        <B className="sk-card h-28" />
        <B className="sk-card h-28" />
      </div>
    </Frame>
  )
}
