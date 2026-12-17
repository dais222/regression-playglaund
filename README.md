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

1. Push this repository to GitHub.
2. Open **Settings → Pages** in the repository.
3. Under **Source**, choose "Deploy from a branch", select the `main` branch and the `/ (root)` folder, then save.

After a few minutes the site will be available at `https://<username>.github.io/<repository>/`.

## Structure

```
index.html   Layout
style.css    Styles
app.js       Statistics, rendering, and interaction
```

No external dependencies: plain JavaScript and the Canvas API.
