-- The jobs of today are the daily limit. Deleting a project must not make the count smaller.
alter table jobs drop constraint jobs_project_id_fkey;
alter table jobs add foreign key (project_id) references projects on delete set null;
