# Inscrições empresariais

As inscrições pertencem à atividade da organização e exigem vínculo ativo com permissão de leitura. O servidor verifica o vínculo em cada transação. Atividades de oportunidade não recebem inscrições neste fluxo.

O limite é opcional. Quando as vagas terminam, a inscrição recebe uma sequência crescente na lista de espera. Ao cancelar uma inscrição confirmada, a transação promove o primeiro membro elegível e cancela entradas de membros sem acesso. A verificação processa até 50 candidatos por operação. Uma fila com mais de 50 entradas inelegíveis consecutivas exige reconciliação administrativa antes da promoção.

As contagens, as inscrições e os registros de auditoria são atualizados na mesma transação. Os testes unitários exercitam as decisões com dados sintéticos. A concorrência real e a criação do índice ainda precisam de homologação no emulador e em ambiente autorizado.

O índice necessário está declarado em `firestore.indexes.json` para a consulta por `status` e `sequence`. A declaração no repositório não implanta o índice no Firebase. O fluxo não altera inscrições globais legadas nem envia e-mails.
