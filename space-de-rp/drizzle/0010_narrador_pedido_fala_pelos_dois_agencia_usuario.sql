-- Regra do dono (2026-12-30): o personagem nunca fala nem age pelo
-- jogador, mas o narrador, quando o dono pede ao diretor para narrar,
-- pode falar/agir pelos dois lados sem problema — na narração sem
-- dono (balão sem nome e sem foto), nunca dentro da mensagem do
-- personagem. A regra vive no arquivo mestre (agencia-usuario,
-- obrigatória): grava uma versão nova imutável copiando a atual e
-- acrescentando só a exceção ao texto existente da regra, sem
-- reescrever o que o dono tiver editado nela. Obrigatória nova vale
-- para todos os chats na hora; as demais regras seguem presas por
-- chat como sempre. Se a regra não existir na versão atual, a versão
-- nova é cópia fiel e nada é inventado.
INSERT INTO master_versions (version, note, created_at)
SELECT COALESCE(MAX(version), 0) + 1,
  'Regra agencia-usuario editada (obrigatoria): narrador pedido pelo dono pode falar pelos dois.',
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM master_versions;
--> statement-breakpoint
INSERT INTO master_rules (id, version, rule_id, slot, text, strength, layer, applies_when, allow_opt_out, verify_how, active)
SELECT
  (SELECT MAX(version) FROM master_versions) || ':' || rule_id,
  (SELECT MAX(version) FROM master_versions),
  rule_id,
  slot,
  CASE
    WHEN rule_id = 'agencia-usuario'
      AND text NOT LIKE '%narrador, quando o dono pede%'
    THEN text || ' Exceção: o personagem nunca fala nem age pelo jogador, mas o narrador, quando o dono pede ao diretor para narrar a cena como narrador, pode falar e agir pelos dois lados sem problema — só nessa narração sem dono (balão sem nome e sem foto), dentro do que o dono pediu para narrar, nunca dentro da mensagem do personagem.'
    ELSE text
  END,
  strength,
  layer,
  applies_when,
  allow_opt_out,
  CASE
    WHEN rule_id = 'agencia-usuario'
      AND verify_how NOT LIKE '%narrador pedido%'
    THEN verify_how || '; exceção só na narração sem dono pedida ao diretor (narrador pedido fala pelos dois)'
    ELSE verify_how
  END,
  active
FROM master_rules
WHERE version = (
  SELECT MAX(version) FROM master_versions
  WHERE version < (SELECT MAX(version) FROM master_versions)
);
