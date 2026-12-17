# Regression Playground

**Live:** https://dais222.github.io/regression-playglaund/

An interactive sandbox for building intuition about simple linear regression. Click to add points to a scatter plot, or drag them around, and watch the regression line, means, medians, and R² update in real time. Drag a single outlier and see how hard it can pull the least-squares line.

## Controls

| Action | Effect |
| --- | --- |
| Click | Add a point (keep holding to drag it into place) |
| Drag | Move a point |
| Right-click / Shift+click | Delete a point (on touch devices, use the "削除モード" (delete mode) button) |
| ⌘Z / Ctrl+Z | Undo |

## What it shows

- Least-squares regression line and its equation
- Mean, median, and standard deviation of x and y
- Slope, intercept, correlation coefficient r, and coefficient of determination R²
- Residuals (toggleable)
- The regression line from before the current drag, for comparison

## Running locally

No build step. Open `index.html` in a browser.

## Deploying to GitHub Pages

Deployment is automated via GitHub Actions (`.github/workflows/deploy.yml`). Every push to `main` triggers a deploy.

To set it up in a fork:

1. Open **Settings → Pages** in the repository.
2. Under **Source**, choose **GitHub Actions** and save.

## Structure

```
index.html   Layout
style.css    Styles
app.js       Statistics, rendering, and interaction
```

No external dependencies: plain JavaScript and the Canvas API.
