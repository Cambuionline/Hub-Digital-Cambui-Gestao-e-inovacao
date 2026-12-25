# HUB Digital Cambuí — Relatório de segurança

## Escopo e limites

Revisão especializada de código e testes adversariais em ambiente local isolado, com Firebase emulado e dados sintéticos. Foram usados testes de autorização, entradas inválidas, limites de requisição, concorrência e isolamento empresarial. Nenhuma invasão destrutiva foi executada em produção. Não foram contratados serviços nem ativados recursos pagos.

## Fase 1 — Revisão especializada

Foram identificados acesso anônimo ao diretório e exposição de informações no HTML, uso de destinatários administrativos desativados, leitura de corpos sem limite em rotas sensíveis, links sujeitos à normalização pelo navegador e exposição de identificadores derivados de e-mail no chat. A revisão também apontou necessidade de reforçar uploads e operações administrativas.

## Fase 2 — Correções

- Diretório e perfil de organizações exigem conta aprovada, retornam campos mínimos e usam respostas privadas sem cache.
- Participação em módulos protegidos exige perfil aprovado. Operações de revisão e configuração administrativa exigem autenticação recente.
- Mensagens ao gestor verificam o administrador ativo e aplicam limite transacional de envio.
- Rotas selecionadas limitam o corpo antes de interpretar JSON. Upload de logotipo valida formato e dimensões e recodifica a imagem para remover metadados.
- Links internos e URLs de logotipo passam por validação. Exportações CSV neutralizam fórmulas e o chat deixa de derivar nomes do e-mail.
- Webhooks rejeitam assinaturas inválidas e identificadores fora do formato esperado.
- Cabeçalhos aplicam restrições de base, objetos e enquadramento. A política CSP mais ampla está em modo de relatório para avaliar compatibilidade.

## Fase 3 — Homologação

- Compilação de produção e verificação TypeScript concluídas.
- 76 testes unitários e 2 testes adicionais de links passaram.
- 5 testes adversariais passaram isoladamente, incluindo credenciais inválidas, perfis pendentes, corpos excessivos, webhook sem assinatura e destinatário administrativo desativado.
- Testes anteriores nesta revisão confirmaram regras do Firestore, concorrência, isolamento empresarial, permissões LiveKit e contrato Resend simulado.
- Navegação autenticada e verificações automatizadas de acessibilidade passaram. A análise manual de acessibilidade permanece necessária.
- A transmissão sintética LiveKit apresentou timeout em duas tentativas nesta revisão. A emissão de permissões limitadas passou. O transporte de mídia requer nova verificação na rede de homologação.

- A regressão final passou em 21 testes, com um teste de transporte de vídeo omitido nessa rodada.

## Fase 4 — Operação e pendências

- Confirmar, no ambiente de produção, regras efetivamente publicadas, configuração de autenticação forte, alertas, retenção de logs e política CSP antes de ampliar sua aplicação.
- Validar backup gerenciado e restauração de uma cópia isolada com procedimentos aprovados. O teste local cobre somente documentos sintéticos.
- Validar entrega real de e-mail e vídeo com contas e infraestrutura autorizadas, sem expor dados pessoais.
- Submeter política de privacidade, retenção e fluxos LGPD à revisão responsável.
- Solicitar avaliação independente periódica e definir escopo formal para testes externos. Não é possível garantir ausência de vulnerabilidades.

## Publicação

O GitHub Actions concluiu a validação da branch e a prévia Vercel ficou pronta. A verificação HTTPS inicial confirmou três respostas de negação e encontrou uma divergência entre 401 e 403 no teste de membros. O teste foi ajustado para aceitar ambas as negações. As verificações seguintes encontraram a autenticação SSO do Vercel, portanto o acesso direto ao diretório na prévia permanece sem confirmação. A proteção foi preservada.

As alterações destinam-se à branch de desenvolvimento. A promoção para produção depende da validação da implantação e das pendências operacionais. Nenhuma porta de infraestrutura compartilhada foi fechada automaticamente.
