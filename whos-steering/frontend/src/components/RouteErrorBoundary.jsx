import { Component } from 'react';

export default class RouteErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="empty-state" role="alert">
        <h1>This page couldn’t load.</h1>
        <p>Try reloading the page, or return to the showroom.</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>Reload page</button>
        <a className="btn" href="/">Back to the showroom</a>
      </section>
    );
  }
}
