"use client";
import mainnet from "@/config/mainnet.json";
import { copy, DIVISIONS } from "@/copy";
import { explorer, league } from "@/lib/chain";
import { useService } from "@/lib/service";
import { day, short } from "@/lib/words";
import { Icon } from "./icons";
import { Part, Title, Wait } from "./ui";

interface Proven {
  snapshots: { gameweek: number; one_source: number; tx: string }[];
  scores: { gameweek: number; tx: string; players: number }[];
  trades: { at: number; tx: string; name: string }[];
  passes: { season: number; name: string; from_division?: number; proof?: string; tx?: string }[];
  upper: Record<string, string> | null;
  [counts: string]: unknown;
}
function Row({ href, name, detail }: { href: string; name: React.ReactNode; detail: string }) {
  return (
    <li>
      <a href={href} target="_blank" rel="noreferrer" className="flex min-h-14 items-center gap-3 px-4">
        <span className="flex-1 font-medium">{name}</span>
        <span className="num text-sm font-semibold text-quiet">{detail}</span>
        <Icon name="out" size={16} className="text-quiet" />
      </a>
    </li>
  );
}
const List = ({ children }: { children: React.ReactNode }) => <ul className="card divide-y divide-line overflow-hidden">{children}</ul>;

export function Proof() {
  const p = useService<Proven>("proof", 60);
  const c = copy.proof;
  const outside = (id: string) => `${mainnet.explorer}/contract/${id}`;
  return (
    <>
      <Title back="/matchday">{c.title}</Title>
      <p className="-mt-2 text-quiet">{c.lead}</p>
      <Part title={`${c.contracts}: ${DIVISIONS.slice(2).reverse().join(", ")}`}>
        <List>
          {Object.entries(league.contracts).map(([name, id]) => (
            <Row key={name} href={explorer("contract", id)} name={name[0].toUpperCase() + name.slice(1)} detail={short(id)} />
          ))}
        </List>
      </Part>
      <Part title={`${c.contracts}: ${DIVISIONS.slice(0, 2).join(", ")}`}>
        {p.data?.upper ? (
          <List>{Object.entries(p.data.upper).map(([name, id]) => <Row key={name} href={outside(id)} name={name} detail={short(id)} />)}</List>
        ) : <p className="text-quiet">{c.upper}</p>}
      </Part>
      <Part title={c.latest}>
        {!p.data ? <Wait on={p} rows={4} /> : <List>{p.data.trades.map((t, i) => <Row key={`${t.tx}${i}`} href={explorer("tx", t.tx)} name={t.name} detail={day(t.at)} />)}</List>}
      </Part>
      {!!p.data?.snapshots.length && (
        <Part title={c.scored}>
          <List>
            {p.data.snapshots.map((s) => <Row key={s.gameweek} href={explorer("tx", s.tx)} name={`${c.gameweek} ${s.gameweek}`} detail={s.one_source ? c.one : short(s.tx)} />)}
            {p.data.scores.map((s) => <Row key={s.tx} href={explorer("tx", s.tx)} name={`${copy.result.points}, ${c.gameweek.toLowerCase()} ${s.gameweek}`} detail={`${s.players}`} />)}
          </List>
        </Part>
      )}
      <Part title={c.passes}>
        <p className="mb-3 text-quiet">{c.passNote}</p>
        {p.data?.passes.length ? <List>{p.data.passes.map((x, i) => <Row key={i} href={explorer("tx", x.proof ?? x.tx ?? "")} name={x.name} detail={`${copy.me.season} ${x.season}`} />)}</List> : <p className="font-medium">{c.noPasses}</p>}
      </Part>
      <Part title={c.copied}>
        <p className="mb-3 text-quiet">{c.copiedNote}</p>
        <List>
          <Row href={outside(mainnet.redstone)} name="RedStone" detail={short(mainnet.redstone)} />
          <Row href={outside(mainnet.reflector)} name="Reflector" detail={short(mainnet.reflector)} />
          <Row href={outside(mainnet.router)} name={`Aquarius. ${c.router}`} detail={short(mainnet.router)} />
        </List>
      </Part>
      <Part title={c.replayed}>
        <p className="text-quiet">{c.replayNote} {copy.replay.assumed}</p>
        <p className="mt-3 text-quiet">{c.house}</p>
      </Part>
    </>
  );
}
