"use client";

import { useEffect, useRef } from "react";
import styles from "@/app/landing.module.css";

export function useLandingMotion() {
  const pageRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const page = pageRef.current;
    const hero = heroRef.current;
    if (!page || !hero) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const selectors = [
      styles.promiseStrip, styles.sectionHeading, styles.workspaceCopy,
      styles.workspaceWindow, styles.journeyHeading, styles.islandCard,
      styles.customerBand, styles.finalCta,
    ].map(name => `.${name}`);
    selectors.push(`.${styles.featureGrid} > article`, `.${styles.faq} h2`, `.${styles.faqList} > details`);
    const targets = Array.from(page.querySelectorAll<HTMLElement>(selectors.join(",")));
    let observer: IntersectionObserver | undefined;
    let frame = 0;

    const updateHero = () => {
      frame = 0;
      const bounds = hero.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, -bounds.top / bounds.height));
      hero.style.setProperty("--hero-progress", progress.toFixed(4));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(updateHero);
    };
    const revealFocused = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest<HTMLElement>("[data-reveal]");
      if (target) { target.dataset.reveal = "visible"; observer?.unobserve(target); }
    };
    const cleanup = () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      frame = 0;
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      page.removeEventListener("focusin", revealFocused);
      delete page.dataset.motion;
      hero.style.removeProperty("--hero-progress");
      targets.forEach(target => {
        target.classList.remove(styles.scrollReveal);
        delete target.dataset.reveal;
        target.style.removeProperty("--reveal-delay");
      });
    };
    const setup = () => {
      cleanup();
      if (preference.matches) return;
      page.dataset.motion = "on";
      if ("IntersectionObserver" in window) {
        observer = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            (entry.target as HTMLElement).dataset.reveal = "visible";
            observer?.unobserve(entry.target);
          });
        }, { threshold: .08, rootMargin: "0px 0px -28px 0px" });
        targets.forEach(target => {
          target.classList.add(styles.scrollReveal);
          const belowFold = target.getBoundingClientRect().top >= window.innerHeight - 28;
          target.dataset.reveal = belowFold ? "pending" : "visible";
          if (target.parentElement?.classList.contains(styles.featureGrid)) {
            const index = Array.from(target.parentElement.children).indexOf(target);
            target.style.setProperty("--reveal-delay", `${index * 70}ms`);
          }
          if (belowFold) observer?.observe(target);
        });
      }
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule, { passive: true });
      page.addEventListener("focusin", revealFocused);
      updateHero();
    };
    setup();
    preference.addEventListener("change", setup);
    return () => { cleanup(); preference.removeEventListener("change", setup); };
  }, []);

  return { pageRef, heroRef };
}
