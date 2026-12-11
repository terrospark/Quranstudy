-- Classical Arabic Teacher Engine (Phase 0): MAQAM (CC BY 4.0) morphology columns
-- and 4-Layer Quranic Comprehension Knowledge Graph reference tables.
--
-- Reference tables are service-role only (RLS enabled, no client policies => default deny).
-- No Quranic linguistic data is invented or inserted here; rows are populated only by the
-- verified zero-mismatch MAQAM importer (server/scripts/import-maqam.ts).

alter table public.quran_words
  add column if not exists imlaei_text text,
  add column if not exists wazn text,
  add column if not exists verb_form text,
  add column if not exists clitics jsonb not null default '[]'::jsonb,
  add column if not exists maqam_features jsonb,
  add column if not exists dataset_source text,
  add column if not exists dataset_version text;

create index if not exists quran_words_lemma_idx
  on public.quran_words (lemma)
  where lemma is not null;

create index if not exists quran_words_wazn_idx
  on public.quran_words (wazn)
  where wazn is not null;

create index if not exists quran_words_chapter_verse_idx
  on public.quran_words (chapter, verse, position);

-- Directed 4-Layer Quranic Comprehension Knowledge Graph (ADR 0008):
--   Layer 1: Huruf & Dama'ir (clitics, particles, pronouns)
--   Layer 2: Sarf (roots, awzan/patterns, lemmas)
--   Layer 3: Nahw / I'rab (5 fragments, clause structures)
--   Layer 4: Balaghah (rhetorical & discourse devices)
create table public.knowledge_nodes (
  id text primary key,
  layer smallint not null check (layer between 1 and 4),
  node_type text not null check (
    node_type in (
      'clitic',
      'particle',
      'root',
      'wazn',
      'lemma',
      'fragment_skill',
      'clause_skill',
      'balaghah_device'
    )
  ),
  arabic_label text not null,
  child_label_key text not null,
  classical_label_key text not null,
  corpus_occurrences int not null default 0 check (corpus_occurrences >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index knowledge_nodes_layer_type_idx
  on public.knowledge_nodes (layer, node_type);

alter table public.knowledge_nodes enable row level security;
grant all on public.knowledge_nodes to service_role;

-- Weighted prerequisite edges powering Fractional Implicit Repetition (FIRe).
create table public.knowledge_edges (
  parent_id text not null references public.knowledge_nodes (id) on delete cascade,
  child_id text not null references public.knowledge_nodes (id) on delete cascade,
  fire_weight numeric(4,3) not null check (fire_weight > 0 and fire_weight <= 1),
  primary key (parent_id, child_id),
  check (parent_id <> child_id)
);

create index knowledge_edges_child_idx on public.knowledge_edges (child_id);

alter table public.knowledge_edges enable row level security;
grant all on public.knowledge_edges to service_role;

-- Many-to-many index mapping each Quranic word location ('chapter:verse:position')
-- to its constituent Layer 1-4 knowledge nodes.
create table public.word_knowledge_nodes (
  location text not null references public.quran_words (location) on delete cascade,
  node_id text not null references public.knowledge_nodes (id) on delete cascade,
  is_core boolean not null default true,
  primary key (location, node_id)
);

create index word_knowledge_nodes_node_idx on public.word_knowledge_nodes (node_id);

alter table public.word_knowledge_nodes enable row level security;
grant all on public.word_knowledge_nodes to service_role;
