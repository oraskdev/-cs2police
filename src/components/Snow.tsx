/**
 * Falling snow for the festive theme. CSS only: three fixed layers of soft dots that drift down at different speeds.
 * Decorative, ignores the pointer, sits behind nothing interactive, and is hidden for visitors who prefer reduced motion.
 */
export function Snow() {
  return (
    <div aria-hidden="true" className="snow">
      <span className="snow-layer snow-a" />
      <span className="snow-layer snow-b" />
      <span className="snow-layer snow-c" />
    </div>
  );
}
