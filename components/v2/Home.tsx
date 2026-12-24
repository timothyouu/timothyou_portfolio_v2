'use client'

import { useState, useEffect, useRef, type CSSProperties } from 'react'
import Image from 'next/image'
import { HOME_PROJECTS, type HomeProject } from '@/data/v2/projects'
import { LINKS } from '@/data/v2/config'
import { CURRENT_VERSION } from '@/data/v2/changelog'
import AsciiImage from './AsciiImage'
import TopBar from './TopBar'
import Footer from './Footer'
import HackathonBadge from './HackathonBadge'
import { scrollToElement } from '@/lib/utils'
import { glideToRow, holdRow } from '@/lib/v2/motion'

const PAGE_SIZE = 5;
const FOLD_MS = 500;
const PROJECT_IMAGE_SIZES = '(max-width: 560px) calc(100vw - 88px), 480px';
const HALF_PREVIEW_SIZES = '(max-width: 560px) calc(50vw - 56px), 228px';

function ProjectImage({ project, image }: { project: HomeProject; image: string }) {
  const [preview, setPreview] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [previewsRequested, setPreviewsRequested] = useState(false);
  const [loadedPreviews, setLoadedPreviews] = useState<string[]>([]);
  const visible = preview || hovered;
  const previewsReady = loadedPreviews.length === project.previews?.length;
  const markPreviewLoaded = (src: string) => {
    setLoadedPreviews((loaded) => loaded.includes(src) ? loaded : [...loaded, src]);
  };

  const dismissFailedPreview = () => {
    setPreview(false);
    setHovered(false);
    setPreviewsRequested(false);
    setLoadedPreviews([]);
  };

  const previews = project.previews;
  if (!previews?.length) {
    return (
      <Image
        src={image}
        alt={project.title}
        width={1600}
        height={900}
        sizes={PROJECT_IMAGE_SIZES}
        className="project-screenshot"
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  return (
    <button
      type="button"
      className="project-image-preview"
      aria-label={`${project.title}: toggle ${previews.map((item) => item.label).join(' and ')} preview`}
      aria-pressed={visible}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') {
          setPreviewsRequested(true);
          setHovered(true);
        }
      }}
      onPointerLeave={() => setHovered(false)}
      onClick={(event) => {
        event.stopPropagation();
        setPreviewsRequested(true);
        setPreview((pinned) => !pinned);
      }}
      onKeyDown={(e) => { if (e.key === 'Escape') { setPreview(false); setHovered(false); } }}
      data-preview={visible && previewsReady}
    >
      <Image src={image} alt={project.label} width={1600} height={900} sizes={PROJECT_IMAGE_SIZES} className="project-preview-cover" />
      {previewsRequested && (
        <span className={`project-preview-images ${previews.length > 1 ? 'multiple' : ''}`} aria-hidden={!visible}>
          {previews.map((item) => (
            <span className="project-preview-item" key={item.src}>
              <Image
                src={item.src}
                alt={`${item.label} mockup`}
                width={1600}
                height={900}
                sizes={previews.length > 1 ? HALF_PREVIEW_SIZES : PROJECT_IMAGE_SIZES}
                loading="eager"
                onLoad={() => markPreviewLoaded(item.src)}
                onError={dismissFailedPreview}
              />
              <span className="project-preview-caption">{item.label}</span>
            </span>
          ))}
        </span>
      )}
      <span className="project-preview-hint">{preview ? 'Tap to unpin preview' : visible ? 'Tap to keep preview' : 'Hover or tap to preview'}</span>
    </button>
  );
}

function ProjectDetail({ project: p }: { project: HomeProject }) {
  return (
    <div className="project-detail">
      {p.image ? (
        <ProjectImage project={p} image={p.image} />
      ) : p.image === null ? (
        <div className="project-coming-soon">coming soon</div>
      ) : (
        <AsciiImage ascii={p.ascii} caption={p.title} label={p.label} width={320} height={160} />
      )}
      <div>{p.detail}</div>
      {p.links && p.links.length > 0 && (
        <div className="project-links">
          {p.links.map((lk) => lk.url
            ? <a key={lk.label} className="project-link" href={lk.url} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>{lk.label} ↗</a>
            : <span key={lk.label} className="project-link disabled">{lk.label}</span>
          )}
        </div>
      )}
    </div>
  );
}

type ProjectRowProps = { project: HomeProject; index: number; expanded: boolean; onToggle: (row: HTMLElement) => void };

function ProjectRow({ project: p, index, expanded, onToggle }: ProjectRowProps) {
  // Details stay mounted while the row folds shut, then leave the page.
  const [mounted, setMounted] = useState(expanded);
  if (expanded && !mounted) setMounted(true);
  useEffect(() => {
    if (expanded || !mounted) return;
    const timer = setTimeout(() => setMounted(false), FOLD_MS);
    return () => clearTimeout(timer);
  }, [expanded, mounted]);

  return (
    <div
      className={`project ${expanded ? 'expanded' : ''}`}
      style={{ '--row': index } as CSSProperties}
      role="group"
      tabIndex={0}
      aria-label={`${p.title}, press Enter for details`}
      onClick={(e) => onToggle(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        onToggle(e.currentTarget);
      }}>
      <div className="project-num">{p.n}</div>
      <div className="project-title">
        {p.title}
        <span className="blurb">{p.blurb}</span>
      </div>
      <div className="project-meta">
        {p.meta.map((m) => <span key={m}>{m}</span>)}
      </div>
      <div className="project-arrow" aria-hidden="true">→</div>
      <div className="project-fold" inert={!expanded}>
        <div>{mounted && <ProjectDetail project={p} />}</div>
      </div>
    </div>
  );
}

export default function Home({ goTo, setSettingsOpen }: { goTo: (p: string) => void; setSettingsOpen: (fn: (o: boolean) => boolean) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [turned, setTurned] = useState<'next' | 'prev' | undefined>();
  const [target, setTarget] = useState<{ row: number } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const L = LINKS;

  const pageCount = Math.max(1, Math.ceil(HOME_PROJECTS.length / PAGE_SIZE));
  const pageStart = page * PAGE_SIZE;
  const pageEnd = Math.min(pageStart + PAGE_SIZE, HOME_PROJECTS.length);
  const pageProjects = HOME_PROJECTS.slice(pageStart, pageEnd);

  const goToPage = (next: number) => {
    setTurned(next > page ? 'next' : 'prev');
    setPage(Math.max(0, Math.min(pageCount - 1, next)));
    setOpen(null);
  };

  const toggle = (i: number, row: HTMLElement) => {
    // When the row above folds shut, keep the clicked one under the pointer.
    if (open !== null && open < i) holdRow(row, row.getBoundingClientRect().top);
    setOpen(open === i ? null : i);
  };

  const openFromBadge = (title: string) => {
    const idx = HOME_PROJECTS.findIndex((p) => p.title === title);
    if (idx < 0) return;
    const row = idx % PAGE_SIZE;
    setPage(Math.floor(idx / PAGE_SIZE));
    setOpen(row);
    setTarget({ row });
  };

  // Runs after the row has rendered, which may be on another page of the list.
  useEffect(() => {
    const row = target && list.current?.children[target.row];
    if (row instanceof HTMLElement) glideToRow(row, 90);
  }, [target]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const title = (e as CustomEvent).detail && (e as CustomEvent).detail.title;
      const idx = HOME_PROJECTS.findIndex((p) => p.title === title);
      if (idx >= 0) {
        setPage(Math.floor(idx / PAGE_SIZE));
        setOpen(idx % PAGE_SIZE);
        scrollToElement('projects');
      }
    };
    window.addEventListener('portfolio:open-project', onOpen);
    return () => window.removeEventListener('portfolio:open-project', onOpen);
  }, []);

  return (
    <div className="shell">
      <TopBar current="home" goTo={goTo} setSettingsOpen={setSettingsOpen} />

      <section className="hero">
        <div className="eyebrow">portfolio / v{CURRENT_VERSION} / 2026</div>
        <h1>
          Timothy<br />Ou
        </h1>
        <div className="identity">
          a <em>full-stack engineer</em><br />&amp; <em>AI builder</em>.
        </div>
        <HackathonBadge onOpenProject={openFromBadge} />
      </section>

      <section className="intro">
        <p><span className="prompt">$</span>whoami</p>
        <p>I'm Timothy, a junior CS student at Cal State Fullerton, building full-stack apps and AI-powered tools.</p>
        <p>I'm a <a className="link" href={L.figma} target="_blank" rel="noopener">Figma Campus Leader</a> and a member of the <a className="link" href={L.openai} target="_blank" rel="noopener">OpenAI Product Lab</a>, where I test the latest OpenAI features. I'm also Director of <a className="link" href={L.fullyhacks} target="_blank" rel="noopener">FullyHacks</a>, working on bringing it to life.</p>
        <p>Previously at CSUF I served as Open Source Officer for <a className="link" href={L.acm} target="_blank" rel="noopener">ACM</a> and supported technical research with a professor at <a className="link" href={L.caltech} target="_blank" rel="noopener">Caltech</a>.</p>
        <p>Reach me via <a className="link" href={L.x} target="_blank" rel="noopener">X</a>, <a className="link" href={L.linkedin} target="_blank" rel="noopener">LinkedIn</a>, or <a className="link" href={L.email}>email</a>. This is my <a className="link" href={L.resume} target="_blank" rel="noopener">resume</a>.</p>
      </section>

      <section id="projects">
        <div className="section-h">
          <h2>Featured Projects</h2>
          <div className="count-nav">
            <button
              type="button"
              className="page-btn"
              aria-label="previous projects"
              disabled={page === 0}
              onClick={() => goToPage(page - 1)}>
              &larr;
            </button>
            <div className="count">{String(pageEnd).padStart(2, '0')} / {String(HOME_PROJECTS.length).padStart(2, '0')}</div>
            <button
              type="button"
              className="page-btn"
              aria-label="next projects"
              disabled={page >= pageCount - 1}
              onClick={() => goToPage(page + 1)}>
              &rarr;
            </button>
          </div>
        </div>
        <div className="projects" ref={list} data-turned={turned}>
          {pageProjects.map((p, i) => (
            <ProjectRow key={p.n} project={p} index={i} expanded={open === i} onToggle={(row) => toggle(i, row)} />
          ))}
        </div>
      </section>

      <Footer />
    </div>);
}
