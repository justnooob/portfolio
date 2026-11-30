'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import Nav from '@/components/Nav';
import FeaturedProducts from '@/components/FeaturedProducts';
import Projects from '@/components/Projects';
import FinalCta from '@/components/FinalCta';
import Footer from '@/components/Footer';
import { useApp } from '@/components/AppProvider';
import { easeOut } from '@/components/motion-utils';
import SplitHeading from '@/components/SplitHeading';
import styles from './projects-index.module.css';
import NevaTripTeaser from './NevaTripTeaser';

/**
 * Отдельная страница со всеми проектами.
 * Hero — крупный заголовок «WORK / РАБОТЫ», под ним грид всех категорий.
 */
export default function ProjectsIndexPage() {
  const { locale } = useApp();

  // Resolve anchors after the page mounts; native scroll is a valid fallback.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const run = (attempt = 0) => {
      if (cancelled) return;
      const hash = window.location.hash.slice(1);
      if (!hash) return;
      let id: string;
      try { id = decodeURIComponent(hash); } catch { return; }
      const el = document.getElementById(id);
      if (!el) {
        if (attempt < 20) timer = setTimeout(() => run(attempt + 1), 80);
        return;
      }
      const top = Math.max(0, window.scrollY + el.getBoundingClientRect().top - 70);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (window.lenis) window.lenis.scrollTo(top, { force: true, immediate: reduce });
      else window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    };
    const fromHash = () => {
      clearTimeout(timer);
      timer = setTimeout(() => run(), 80);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('popstate', fromHash);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('hashchange', fromHash);
      window.removeEventListener('popstate', fromHash);
    };
  }, []);

  return (
    <main>
      <Nav />

      <section className={styles.hero} data-section="hero">
        <motion.div
          className={styles.heroInner}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: easeOut }}
        >
          <SplitHeading
            as="h1"
            className={styles.title}
            text={locale === 'ru' ? 'РАБОТЫ' : 'WORK'}
            type="chars"
            delay={0.25}
            stagger={0.05}
          />
        </motion.div>
      </section>

      <FeaturedProducts hideBanner />
      <NevaTripTeaser />
      <Projects olderOnly />
      <FinalCta />
      <Footer />
    </main>
  );
}

