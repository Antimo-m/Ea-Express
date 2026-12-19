import { useContext, useState } from "react";
import { FormErrorsContext } from "../context/FormErrorsContext";

const hints = {
  prepaid: "Il destinatario non paga nulla. La spedizione è a carico tuo.",
  cod: "Il destinatario paga alla consegna il valore del pacco più la spedizione. Il totale compare nel riepilogo.",
};

/**
 * «La merce è già stata pagata?»: l'unica scelta del mittente. Chi paga la spedizione e l'importo da riscuotere
 * li calcola il server e li mostra nel riepilogo.
 */
export default function GoodsPaymentFields({ order, shippingType }) {
  const errors = useContext(FormErrorsContext);
  const [mode, setMode] = useState(order?.goods_payment || "");
  const outsideRegion = shippingType === "external";
  if (outsideRegion && mode === "cod") setMode("");
  const error = errors.goods_payment;

  return (
    <fieldset className="goods-payment-group">
      <legend>La merce è già stata pagata?<span className="required-mark" aria-hidden="true"> *</span></legend>
      <div className="sender-choice">
        <label><input type="radio" name="goods_payment" value="prepaid" checked={mode === "prepaid"} onChange={() => setMode("prepaid")} required /><span>Sì, la merce è già stata pagata</span></label>
        <label><input type="radio" name="goods_payment" value="cod" checked={mode === "cod"} onChange={() => setMode("cod")} disabled={outsideRegion} required /><span>No, paga il destinatario alla consegna</span></label>
      </div>
      {outsideRegion && <small className="field-help">Il pagamento alla consegna non è disponibile per le spedizioni fuori regione.</small>}
      {mode && !outsideRegion && <p className="goods-payment-hint" role="status">{hints[mode]}</p>}
      {mode === "prepaid" && outsideRegion && <p className="goods-payment-hint" role="status">{hints.prepaid}</p>}
      {error && <small className="field-error" role="alert">{Array.isArray(error) ? error.join(" ") : error}</small>}
    </fieldset>
  );
}
