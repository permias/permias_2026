import { useEffect, useState } from 'react';
import { Seo } from '../components/Seo.jsx';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { PAGE_PHOTOS } from '../data/photos.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { pageTabTitle } from '../utils/seo.js';
import { IconArrowUpRight, IconSearch } from '../components/ui/Icons.jsx';
import { cn } from '../utils/cn.js';

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
const JOB_TYPES = ['all', 'internship', 'new-grad'];

function JobTypeTabs({ value, onChange, t }) {
  return (
    <div role="group" aria-label={t('jobs.filter.type')} className="glass-photo inline-flex flex-wrap rounded-full p-1">
      {JOB_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={value === type}
          onClick={() => onChange(type)}
          className={cn(
            'min-h-[44px] rounded-full px-4 text-sm font-semibold transition-colors',
            value === type ? 'bg-white text-night shadow-soft' : 'text-white/90 hover:text-white',
          )}
        >
          {t(`jobs.type.${type}`)}
        </button>
      ))}
    </div>
  );
}

function JobCard({ job, lang, t }) {
  const date = job.posted_at ? new Date(job.posted_at) : null;
  const posted = date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', { dateStyle: 'medium' }).format(date)
    : null;

  return (
    <article className="flex h-full flex-col rounded-[24px] border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">{t(`jobs.type.${job.type}`)}</span>
        {posted && <span className="text-sm text-muted-foreground">{t('jobs.posted', { date: posted })}</span>}
      </div>
      <h2 className="mt-4 font-display text-[25px] leading-tight text-ink">{job.title}</h2>
      <p className="mt-2 text-[16px] font-semibold text-ink/80">{job.company || t('jobs.company.unknown')}</p>
      {job.location && <p className="mt-1 text-[15px] text-muted-foreground">{job.location}</p>}
      {job.description && <p className="mt-4 line-clamp-4 text-[15px] leading-relaxed text-ink/75">{job.description}</p>}
      <a
        href={job.apply_url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-auto inline-flex min-h-[46px] items-center gap-2 self-start pt-5 text-[15px] font-semibold text-accent hover:underline"
      >
        {t('jobs.apply')}
        <IconArrowUpRight className="h-4 w-4" />
      </a>
    </article>
  );
}

export function Jobs() {
  const { t, lang } = useLanguage();
  const [type, setType] = useState('all');
  const [queryInput, setQueryInput] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ type, page: String(page) });
    if (query) params.set('q', query);
    if (location) params.set('location', location);

    fetch(`${API_BASE}/api/jobs?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          return { jobs: [], hasMore: false, error: response.status === 503 ? 'not-configured' : 'load' };
        }
        const payload = await response.json();
        if (!Array.isArray(payload.jobs)) throw new Error('Invalid jobs response');
        return { jobs: payload.jobs, hasMore: Boolean(payload.has_more), error: '' };
      })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.error) {
          if (page === 1) setJobs([]);
          setHasMore(false);
        } else if (page === 1) {
          setJobs(result.jobs);
        } else {
          setJobs((current) => {
            const existing = new Set(current.map((job) => `${job.type}-${job.id}`));
            return [...current, ...result.jobs.filter((job) => !existing.has(`${job.type}-${job.id}`))];
          });
        }
        if (!result.error) setHasMore(result.hasMore);
        setError(result.error);
      })
      .catch((err) => {
        if (err.name !== 'AbortError' && !controller.signal.aborted) {
          if (page === 1) setJobs([]);
          setError('load');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => controller.abort();
  }, [type, query, location, refresh, page]);

  const submitSearch = (event) => {
    event.preventDefault();
    setLoading(true);
    setJobs([]);
    setHasMore(false);
    setError('');
    setPage(1);
    setQuery(queryInput.trim());
    setLocation(locationInput.trim());
    setRefresh((current) => current + 1);
  };

  const changeType = (nextType) => {
    if (nextType === type) return;
    setLoading(true);
    setJobs([]);
    setHasMore(false);
    setError('');
    setPage(1);
    setType(nextType);
  };

  const retry = () => {
    setLoading(true);
    setLoadingMore(false);
    setJobs([]);
    setHasMore(false);
    setError('');
    setPage(1);
    setRefresh((current) => current + 1);
  };

  const loadMore = () => {
    setLoadingMore(true);
    setPage((current) => current + 1);
  };

  return (
    <>
      <Seo
        title={pageTabTitle(t('jobs.title'))}
        description={t('jobs.sub')}
        path="/jobs"
      />
      <PageHeader image={PAGE_PHOTOS.jobs} title={t('jobs.title')} description={t('jobs.sub')}>
        <JobTypeTabs value={type} onChange={changeType} t={t} />
      </PageHeader>

      <section className="container-x page-pad mt-12 md:mt-16" aria-label={t('jobs.search.label')}>
        <form onSubmit={submitSearch} className="grid gap-3 rounded-[24px] border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_auto] sm:p-5">
          <label className="flex min-h-[50px] items-center gap-3 rounded-[14px] border border-ink/15 px-4 focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/10">
            <IconSearch className="h-5 w-5 shrink-0 text-ink/50" />
            <span className="sr-only">{t('jobs.search.keywords')}</span>
            <input
              type="search"
              value={queryInput}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder={t('jobs.search.keywords')}
              className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink/45"
              maxLength={100}
            />
          </label>
          <label className="flex min-h-[50px] items-center rounded-[14px] border border-ink/15 px-4 focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/10">
            <span className="sr-only">{t('jobs.search.location')}</span>
            <input
              type="search"
              value={locationInput}
              onChange={(event) => setLocationInput(event.target.value)}
              placeholder={t('jobs.search.location')}
              className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink/45"
              maxLength={100}
            />
          </label>
          <button type="submit" className="min-h-[50px] rounded-[14px] bg-ink px-6 text-[15px] font-semibold text-mist transition-colors hover:bg-ink/85">
            {t('jobs.search.submit')}
          </button>
        </form>

        <div className="mt-8 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-[28px] text-ink">{t('jobs.results')}</h2>
          {!loading && !error && <p className="text-sm text-muted-foreground">{t('jobs.count', { n: jobs.length })}</p>}
        </div>

        {loading && jobs.length === 0 ? (
          <p role="status" className="mt-6 rounded-[20px] border border-border p-8 text-center text-muted-foreground">{t('jobs.loading')}</p>
        ) : error && jobs.length === 0 ? (
          <div role="alert" className="mt-6 rounded-[20px] border border-border p-8 text-center">
            <p className="text-[16px] text-ink">{t(error === 'not-configured' ? 'jobs.notConfigured' : 'jobs.loadError')}</p>
            <button type="button" onClick={retry} className="mt-4 min-h-[44px] rounded-[12px] bg-ink px-5 text-sm font-semibold text-mist">
              {t('jobs.retry')}
            </button>
          </div>
        ) : jobs.length === 0 ? (
          <div className="mt-6 rounded-[20px] border border-border p-8 text-center">
            <p className="text-muted-foreground">{t('jobs.empty')}</p>
            {hasMore && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={loadMore}
                className="mt-4 min-h-[44px] rounded-[12px] bg-ink px-5 text-sm font-semibold text-mist disabled:cursor-wait disabled:opacity-70"
              >
                {t(loadingMore ? 'jobs.loadingMore' : 'jobs.loadMore')}
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {jobs.map((job) => (
                <li key={`${job.type}-${job.id}`}>
                  <JobCard job={job} lang={lang} t={t} />
                </li>
              ))}
            </ul>
            {error && (
              <div role="alert" className="mt-6 rounded-[20px] border border-border p-6 text-center">
                <p className="text-[16px] text-ink">{t('jobs.loadError')}</p>
                <button type="button" onClick={retry} className="mt-3 min-h-[44px] rounded-[12px] bg-ink px-5 text-sm font-semibold text-mist">
                  {t('jobs.retry')}
                </button>
              </div>
            )}
            {hasMore && !error && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={loadMore}
                  className="min-h-[48px] rounded-[14px] bg-ink px-6 text-[15px] font-semibold text-mist transition-colors hover:bg-ink/85 disabled:cursor-wait disabled:opacity-70"
                >
                  {t(loadingMore ? 'jobs.loadingMore' : 'jobs.loadMore')}
                </button>
              </div>
            )}
          </>
        )}

        <p className="mt-8 text-sm leading-relaxed text-muted-foreground">{t('jobs.attribution')}</p>
      </section>
    </>
  );
}
