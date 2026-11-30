import DataPanel from "../components/DataPanel";
import FilterToolbar from "../components/FilterToolbar";
import { useSearchParams } from "react-router";
import { listConversations } from "../api/messages";
import { useApi } from "../hooks/useApi";
import { Header, State, OrderList, Pagination, Field } from "../components/UI";
// Compaiono solo le spedizioni in cui è stato scambiato almeno un messaggio, dall'ultimo scambio.
const emptyStates = {
  all: { title: "Nessuna conversazione per ora.", text: "Apri una spedizione in corso e scrivi al rider: la conversazione comparirà qui dopo il primo messaggio.", icon: "chat-dots" },
  unread: { title: "Nessuna conversazione da leggere per ora.", text: "Quando il rider o EA-Express ti scrivono, le nuove risposte compariranno qui.", icon: "check2-all" },
  open: { title: "Nessuna conversazione attiva.", text: "Le conversazioni delle spedizioni in corso compariranno qui.", icon: "chat-dots" },
  closed: { title: "Nessuna conversazione chiusa.", text: "Alla consegna la conversazione si chiude e resta consultabile qui.", icon: "lock" },
};
export default function MessagesPage() {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries([...params].filter(([key]) => ["q", "filter", "page"].includes(key)));
  const resource = useApi(listConversations, values, true);
  const filter = emptyStates[values.filter] ? values.filter : "all";
  return (
    <>
      <Header title="Parliamone, direttamente." description="Le conversazioni con il rider e con EA-Express, dalla più recente." />
      <DataPanel title="Conversazioni" description="Alla consegna la conversazione si chiude: puoi sempre rileggerla." className="orders-register data-panel--flush" count={resource.data?.meta?.total}>
        <FilterToolbar key={params.toString()} count={values.filter && values.filter !== "all" ? 1 : 0}
          onApply={setParams} onReset={() => setParams({})}
          search={<Field label="Cerca" name="q" placeholder="Cerca ordine, destinatario o città…" defaultValue={values.q || ""} maxLength={100} />}
          primary={<Field label="Conversazioni"><select name="filter" defaultValue={filter}><option value="all">Tutte</option><option value="unread">Da leggere</option><option value="open">Attive</option><option value="closed">Chiuse</option></select></Field>} />
        <State resource={resource}>
          {(data) => (
            <>
              <OrderList orders={data.data} base="/messages" messages empty={values.q ? undefined : emptyStates[filter]} />
              <Pagination meta={data.meta} onPage={(page) => setParams({ ...values, page })} />
            </>
          )}
        </State>
      </DataPanel>
    </>
  );
}
