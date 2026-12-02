---
name: experiment-economics
description: Cálculo riguroso de KPIs comerciales (CPQL, tasa de cierre, CAC, contribución después de adquisición) cumpliendo ET01..ET06, G04, G11 y G15.
---

# Economía de Experimentos y Contratos de Métricas (`O15`–`O17`, `O27`, `O31`, `ET01`–`ET06`)

## Reglas Inquebrantables de Cálculo
1. **Denominador cero = `not_computable` (`ET02`):** usar siempre `computeRatio()` (`src/contracts/common.ts`); nunca devolver `Infinity` ni `0%` inventado.
2. **Monedas y escalas estrictas (`ET04`):** usar `addMoney()` / `subtractMoney()` en unidades menores enteras; prohibido sumar CRC y USD sin tipo de cambio registrado.
3. **Deduplicación de costos (`ET03`):** conciliar por `provider_expense_key` (`O27`) para no descontar dos veces el mismo gasto entre reporte de plataforma y factura.
4. **Una venta real, créditos separados (`ET05`):** si dos plataformas reclaman atribución sobre el mismo `Sale`, conservar una sola venta neta y separar los créditos en `attribution_records`.
5. **Devoluciones y cancelaciones (`ET06`):** registrar revisiones trazables (`refunds`) sin borrar historial previo.
6. **Cohortes inmaduras = `provisional` (`ET02`):** respetar `typical_days` del ciclo de venta (`O01`) y `maturity_rule` (`O15`) antes de emitir decisión definitiva (`O31`).

## Fórmula de Control (`Sección 12.4` / `ET01`)
- `Contribución antes de adquisición = Ingresos netos - Costos variables`
- `Contribución después de adquisición = Contribución antes de adquisición - Costos totales de marketing/adquisición asignados`
- `Retorno de marketing observado = (Contribución antes de adquisición - Costos de marketing) / Costos de marketing` (etiquetado siempre como **observado**, nunca ROI causal sin método experimental `G15`).
