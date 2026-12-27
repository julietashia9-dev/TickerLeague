import { copy } from "@/copy";
import { Title } from "./ui";

export function Rules() {
  return (
    <>
      <Title back="/matchday">{copy.rules.title}</Title>
      <nav aria-label={copy.rules.title} className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-3 sm:mx-0 sm:flex-wrap sm:px-0">
        {copy.rules.parts.map(([id, title]) => (
          <a key={id} href={`#${id}`} className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-card px-4 text-sm font-semibold shadow-lift">{title}</a>
        ))}
      </nav>
      <div className="grid gap-4">
        {copy.rules.parts.map(([id, title, lines]) => (
          <section key={id} id={id} className="card scroll-mt-6 p-5 sm:p-6">
            <h2 className="text-2xl font-bold">{title}</h2>
            <ul className="mt-3 grid gap-3 leading-relaxed">
              {lines.map((l) => (
                <li key={l} className={l.startsWith("Example") ? "rounded-xl bg-brand/18 px-4 py-3" : "text-quiet"}>{l}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
