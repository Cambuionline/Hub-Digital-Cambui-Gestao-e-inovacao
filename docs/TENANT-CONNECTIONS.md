# Conexões empresariais

O fluxo empresarial mantém solicitações e mensagens separadas das conexões pessoais legadas. Uma organização ativa e aprovada pode solicitar conexão a outra organização ativa e aprovada. A organização destinatária aceita ou recusa. Qualquer lado pode encerrar uma conexão aceita.

As permissões `connections.read`, `connections.manage` e `connections.message` são verificadas no servidor com o vínculo ativo da organização selecionada. As mensagens ficam disponíveis somente aos lados de uma conexão aceita, enquanto ambas as organizações estiverem ativas e aprovadas. A identificação exibida na conversa é a organização remetente.

A solicitação tem limite de 20 novas conexões por organização por dia. O par de organizações tem um registro único. Solicitações recusadas, canceladas ou encerradas permanecem registradas e não podem ser recriadas por este fluxo. Mensagens têm limite de tamanho e intervalo mínimo de dois segundos por usuário e conexão.

As regras foram cobertas por testes unitários e negativas HTTP locais. Aceite, revogação e concorrência com duas organizações sintéticas ainda precisam de homologação autenticada. Nenhum dado legado foi migrado.
