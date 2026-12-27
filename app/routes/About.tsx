import { Link } from 'react-router';
import Breadcrumbs from '~/components/Breadcrumbs';
import { BrowserTitle } from '~/components/BrowserTitle';
import ColorDisclaimer from '~/components/ColorDisclaimer';

export default function AboutPage() {
  return (
    <>
      <BrowserTitle title="About" />
      <Breadcrumbs items={[{ label: 'About' }]} />

      <article className="max-w-2xl">
        <h1 className="font-pixel text-4xl">About RetroStitcher</h1>
        <p className="mt-6 text-lg">
          Welcome to RetroStitcher, a collection of video game of yesteryear sprites turned into
          cross stitch patterns. I've created these patterns because I love the old video games of
          my youth, I love cross stitching, and I love long, tedious, and painful processes that one
          most go through in order to embark on a project like this.
        </p>
        <p className="mt-4 text-lg">
          I share them here for your enjoyment. I hope you can make something awesome with them.
        </p>

        <h2 className="mt-12 font-pixel text-2xl">Reading a chart</h2>
        <ul className="mt-4 list-disc space-y-2 pl-6">
          <li>Each square on the chart is one cross stitch.</li>
          <li>
            Each color has its own symbol. The floss list next to the chart gives the DMC number and
            a stitch count for every color.
          </li>
          <li>
            Bold grid lines mark every 10 stitches, and the numbers along the edges count them.
          </li>
          <li>
            The orange triangles on the bottom and right edges mark the center of the design, a good
            place to start stitching.
          </li>
        </ul>

        <h2 className="mt-12 font-pixel text-2xl">Tips</h2>
        <ul className="mt-4 list-disc space-y-2 pl-6">
          <li>
            Click a color in the floss list, or any stitch on the chart, to highlight that color.
          </li>
          <li>Switch to "Symbols" to see the chart in black and white, the way it prints best.</li>
          <li>Use the size calculator to see how big a design will be on your fabric.</li>
          <li>
            Press <kbd className="rounded border border-ink/20 px-1.5 text-sm">/</kbd> anywhere to
            jump to search.
          </li>
        </ul>

        <ColorDisclaimer className="mt-12 text-sm text-slate-500 dark:text-slate-400" />

        <Link to="/browse" className="btn-primary mt-8">
          Start browsing
        </Link>
      </article>
    </>
  );
}
