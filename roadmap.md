# GridWise frontend

# Instant scenario selection
- [x] Make saved scenarios and map scenario choices directly selectable
- [x] Apply selected effects to both map views immediately with an active indicator
- [x] Verify switching, baseline restoration, and both map views

# Grid workspace overhaul
- [x] Simplify city setup, navigation and provider / scenario controls
- [x] Improve map visibility, inspection and 2D / 3D view controls
- [x] Verify real city selection, provider changes, scenarios, manual network and mobile layout

- [x] Shared design system and homepage
- [x] Consumer dashboards, appliance scan, savings, history and goals
- [x] Engineering workspace, assets, reports and city visualization
- [x] Scenario controls and predetermined results
- [x] Browser verification and routing tests

# Blank user workspaces

- [x] Remove visible demo rows, metrics, charts, identities and notifications from both modes
- [x] Add session-only create, edit and delete controls for user entries
- [x] Verify empty and populated workflows in both modes

# City-based grid and source export

- [x] Search cities using live public location data
- [x] Load mapped roads, building footprints and power infrastructure plus local weather
- [x] Match 2D and 3D geometry to the selected mapped area; distinguish measured and estimated details
- [x] Offer location-linked scenario context without invented simulation results
- [x] Verify real-city search and both views
- [x] Export a clean source folder and archive, excluding secrets, dependencies and generated output

# Electricity focus

- [x] Restore access to manual network editing while a city is selected
- [x] Surface mapped operators, electrical assets and voltage without inventing live electricity data
- [x] Verify city and manual network switching
- [ ] Connect provider electricity data — waiting for the provider and an available data source

# Provider-to-house presentation
- [x] Use black-and-blue map colors and licensed 3D house models
- [x] Draw blue illustrative feeder paths beneath homes from a selected provider connection
- [x] Add source selection and animation controls; distinguish illustrative flow from measured provider data
- [x] Verify both diagrams and reduced-motion behavior

# City provider selection
- [x] Add a city-scoped provider picker using available public electrical names and a manual fallback
- [x] Pair provider selection with a mapped connection when available
- [x] Verify provider selection, city changes and the existing diagram flows

# Flower Mound coverage
- [x] Research city delivery utilities independently of neighborhood power tags
- [x] Offer Oncor and CoServ Electric with address-dependent service and source links
- [x] Show illustrative flow to unknown-use mapped buildings when home tags are missing
- [x] Verify Flower Mound selection and electricity paths in both diagrams

# Grid settings and checks
- [x] Redraw illustrative provider geometry when provider changes, without implying real service territories
- [x] Add selection statistics and provider / connection / full-settings validation controls
- [x] Verify provider changes, checks, statistics, and stale result handling in both diagrams

# Active diagram scenarios
- [x] Apply saved city scenarios to shared 2D/3D flow with explicit illustrative effects
- [x] Add active scenario selection and diagram on the scenarios page
- [x] Verify creation, activation, navigation, edits and baseline restoration

# Uploaded consumer photo scanning
- [x] Integrate updated consumer scan without restoring sample dashboards
- [x] Validate uploaded images on the server and connect appliance identification
- [x] Verify photo analysis, review, saving and validation tests

# Photo submission access
- [x] Add photo-upload access from household and appliance pages
- [x] Move photo scanning into the add-appliance popup and remove the top-of-page and sidebar entries
- [x] Make the photo submission action explicit
- [x] Verify upload access and photo submission

# Catalog-backed appliance scan
- [x] Match a readable make and model against category-matched ENERGY STAR catalogs
- [x] Remove label-photography instructions from the scan flow
- [x] Verify exact model match, no-match note, save into inventory and tests

# Appliance presets
- [x] Add category-filtered device presets with editable typical wattages
- [x] Verify preset selection, custom entries and appliance editing

# Appliance usage tracking
- [x] Replace the dashboard inventory with appliance search and active timers
- [x] Add manual duration entries and individual / full history deletion
- [x] Verify time, energy estimates, navigation and deletion

# Missing power ratings
- [x] Ask for an information-sticker photo when the selected appliance has no rated power
- [x] Show sticker locations tailored to the selected or scanned appliance
- [x] Verify the photo prompt, changing guidance and existing appliance-saving flow

# Accounts and saved appliances
- [x] Add social account sign-in, session-aware account controls and sign-out
- [x] Save appliances and editable display names privately to each account
- [x] Load appliances on other sessions and devices; keep other entries session-only
- [x] Verify sign-in, appliance create/edit/delete, profile editing and persistence
