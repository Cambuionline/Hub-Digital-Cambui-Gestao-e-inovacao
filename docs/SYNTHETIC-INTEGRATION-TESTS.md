# Testes de fluxos com dados sintéticos

`npm test` inclui os testes em `tests/integration/tenant-flows.test.mjs`. Para executá-los isoladamente, use `npm run test:integration:synthetic`.

O adaptador em `tests/support/route-harness.mjs` executa os handlers reais com autenticação simulada e um armazenamento em memória. Ele serializa transações, verifica leituras antes de escritas e aplica as alterações somente após sucesso. Não utiliza credenciais nem acessa serviços externos.

Os cenários cobrem inscrições e promoção, revogação, conexões e mensagens, transferência de propriedade, reservas e cancelamento de atividades. O adaptador simplifica o comportamento do Firestore. Os resultados ainda exigem confirmação no emulador oficial e em homologação com autenticação, índices e concorrência reais.
