# Simulação de reconciliação empresarial

O comando lê um arquivo JSON local e imprime somente contagens agregadas. Não acessa Firebase e não executa alterações.

```sh
node --experimental-strip-types scripts/plan-tenant-reconciliation.mjs entrada.json
```

A entrada é uma lista de objetos com `organizationId`, `ownerUid`, `ownerVerified`, `ownerProfileApproved`, `tenant` e `ownerMembership`. Use `null` quando um documento não existir. Os dois indicadores de verificação devem refletir evidências obtidas em ambiente autorizado. Campos ausentes ou conflitos bloqueiam a proposta correspondente. Organizações repetidas são bloqueadas.

Exemplo inteiramente sintético

```json
[{"organizationId":"organization001","ownerUid":"owner1","ownerVerified":true,"ownerProfileApproved":true,"tenant":null,"ownerMembership":null}]
```

As contagens representam propostas e podem se sobrepor. A simulação não substitui inventário completo, backup, revisão de divergências e aprovação específica de uma migração.
