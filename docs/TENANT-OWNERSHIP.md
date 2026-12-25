# Transferência de propriedade

O proprietário atual propõe um membro ativo com perfil aprovado. O destinatário precisa aceitar. As duas ações exigem autenticação recente, de até dez minutos. A proposta expira após 48 horas e pode ser cancelada pelo proprietário.

O servidor verifica a titularidade na organização, no tenant e no vínculo de proprietário. A transferência atualiza esses registros na mesma transação, registra auditoria e altera o proprietário anterior para gestor. As permissões específicas dos dois vínculos são removidas para aplicar os papéis padrão.

O fluxo exige homologação com duas contas sintéticas, inclusive concorrência, expiração e revogação. Nenhuma transferência foi executada em dados reais durante a implementação.
