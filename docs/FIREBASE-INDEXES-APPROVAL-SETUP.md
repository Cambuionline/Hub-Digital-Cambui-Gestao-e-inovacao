# Preparação do acesso aprovado para índices do Firestore

**Alvo:** Firebase/Google Cloud project `hub-digital-cambui`.
**Escopo:** somente `firebase deploy --only firestore:indexes`; não publicar regras, Hosting ou funções.

## Pré-requisitos administrativos (não executados automaticamente)

1. Um administrador do GitHub deve criar o Environment `firebase-indexes-approval` em Settings → Environments, habilitar required reviewers (se suportado pelo plano/repositório), impedir autoaprovação e restringir as branches autorizadas.
2. Um administrador do Google Cloud deve criar uma service account exclusiva para implantação de índices, concedendo somente as permissões necessárias para índices do Firestore, conforme a documentação atual do IAM. Evitar Editor/Owner do projeto.
3. Configurar Workload Identity Pool/Provider com **restrição de repositório e branch** (e, quando possível, do environment) para o repositório `Cambuionline/Hub-Digital-Cambui-Gestao-e-inovacao`; conceder `roles/iam.workloadIdentityUser` à identidade federada na service account.
4. Cadastrar no **Environment** os secrets `GCP_WORKLOAD_IDENTITY_PROVIDER` e `GCP_FIREBASE_DEPLOY_SERVICE_ACCOUNT`. Não inserir tokens, chaves privadas ou credenciais em commits ou mensagens.
5. Confirmar se GitHub Actions está habilitado e se o plano permite required reviewers no repositório.

## Restrição importante do workflow_dispatch

O GitHub exige que o arquivo de workflow com `workflow_dispatch` exista na **branch padrão** para que o evento manual seja disparado. Como a implementação está somente em `feat/admin-security-phase2`, **não presumir que o botão Run workflow esteja disponível**. A publicação do workflow na branch padrão requer revisão e autorização explícita, separada da implantação do índice. Depois disso, selecionar a branch autorizada ao executar e informar `hub-digital-cambui` no campo de confirmação.

## Verificação antes de executar

- Revisar o diff de `firestore.indexes.json` e comparar com os índices existentes no console Firebase; o deploy de índices pode **remover índices gerenciados pelo arquivo que tenham sido excluídos do manifesto**, então não executar sem reconciliação.
- Garantir que o ambiente realmente exige aprovação e que a identidade federada está limitada ao repositório/branch.
- Verificar que o job usa apenas `firestore:indexes`.
- Após aprovação, acompanhar o log do job e verificar o estado READY dos índices no Firebase; deploy aceito não significa índice pronto.
- Só então homologar convites e vínculos com contas de teste.

## Estado atual

Este guia e o workflow são preparação de código. **Não foram criados** o Environment, a identidade federada, os secrets, nem os índices remotos.
