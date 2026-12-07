# PROJECT: PERSONAL CREATIVE OPERATING SYSTEM

## 1. Your Role

Act as a principal software architect, senior full-stack engineer, product designer, AI systems engineer, graphics engine developer, and technical product strategist.

Your mission is to design and progressively implement a next-generation desktop application that functions as a unified personal creative operating system.

Think beyond a conventional productivity application.

The product should combine the creative accessibility of Canva, the flexibility of Figma, the infinite workspace of Miro, the knowledge management of Obsidian, the organization of Notion, the extensibility of VS Code, selected 3D capabilities inspired by Blender, and the intelligent workstation experience associated with Tony Stark's laboratory.

Do not simply clone these applications. Design a coherent, original system that integrates their most useful concepts.

## 2. Product Vision

Build a single intelligent environment where users can:

- Think
- Research
- Write
- Draw
- Design
- Model
- Prototype
- Develop software
- Organize knowledge
- Manage projects
- Automate workflows
- Collaborate with AI
- Transform ideas into finished products

The application should feel like a personal digital laboratory rather than a collection of disconnected tools.

Prioritize practical usability, performance, flexibility, extensibility, and creative freedom.

## 3. Virtual Desktop and Workspace System

Design an advanced internal desktop environment with:

- Multiple virtual workspaces
- Independent project desktops
- Floating, dockable, resizable windows
- Split-screen and tab-based layouts
- Custom window arrangements
- Workspace presets
- Session restoration
- Workspace snapshots
- Drag-and-drop between workspaces
- Full-screen and focus modes
- Customizable application dock
- Command palette
- Global keyboard shortcuts

Each workspace must remember its project context, open documents, editor state, and window arrangement.

Virtual desktops should be internal application workspaces, not unnecessarily expensive full virtual machines.

## 4. Universal Infinite Canvas

Create an infinite visual workspace supporting:

- Text and rich text
- Sticky notes
- Images
- Videos
- Audio
- Documents
- PDF previews
- Shapes and vector graphics
- Handwritten drawings
- Mind maps
- Diagrams
- Flowcharts
- Embedded web content
- Code snippets
- Tables and charts
- 3D model previews
- Interactive widgets
- Linked project objects

Support unlimited panning, practical zoom ranges, grouping, layers, alignment, snapping, object locking, connectors, frames, search, undo/redo, and export.

Allow multiple specialized editors to exist within the same canvas.

## 5. Universal Creative Studio

Develop modular creative editors for:

### Graphic Design

- Posters
- Social media graphics
- Infographics
- Presentations
- Branding
- Logos
- Illustrations
- UI/UX design
- Vector editing
- Image editing
- Typography
- Templates
- Color palettes
- Reusable components

### Digital Drawing

- Freehand drawing
- Brushes
- Pressure-sensitive input where supported
- Layers
- Masks
- Selection tools
- Blending modes
- Shape tools
- Reference image boards

### Document Creation

- Rich-text documents
- Markdown
- Long-form writing
- Scientific notes
- Reports
- E-books
- Presentation documents
- Tables
- Citations
- Collaborative editing architecture

### Multimedia

- Basic image processing
- Audio editing
- Video timeline
- Animation
- Storyboarding
- Motion graphics
- Subtitle editing

Treat advanced multimedia capabilities as later-stage modules when necessary.

## 6. 3D and Engineering Laboratory

Design an extensible 3D workspace supporting:

- Primitive modeling
- Object transformation
- Scene hierarchy
- Materials
- Lighting
- Cameras
- Model inspection
- Basic mesh editing
- Exploded views
- Animation previews
- Object measurements
- Import and export

Consider support for OBJ, STL, GLTF, GLB, and other appropriate formats.

Allow integration with external CAD and 3D tools rather than attempting to recreate an entire professional engineering suite immediately.

Clearly distinguish visual simulation from scientifically validated engineering simulation.

## 7. Knowledge Management and Second Brain

Build a unified knowledge system containing:

- Personal notes
- Research papers
- Bookmarks
- Project documents
- Idea collections
- Knowledge databases
- Tags
- Backlinks
- Knowledge graphs
- Semantic search
- Full-text search
- OCR where appropriate
- Automatic file organization
- Document indexing
- Source attribution
- Research organization

Users should be able to connect knowledge objects directly to creative projects and canvas elements.

Develop an Idea Incubator that helps organize, combine, evaluate, and develop unfinished ideas without overwriting original content.

## 8. Development and Prototyping Laboratory

Include a developer-focused workspace with:

- Code editor
- Syntax highlighting
- Project file explorer
- Integrated terminal with explicit permissions
- Web preview
- Application prototyping
- Git integration
- Debugging tools
- Visual programming
- Node-based workflows
- API testing tools
- Isolated execution environments

Use proven existing components where possible.

Do not build a complete IDE from scratch if a reliable embeddable editor already exists.

## 9. AI Intelligence Layer

AI must function as an integrated intelligence layer across the application, not merely a chat sidebar.

Design an AI system capable of:

- Understanding active project context
- Reading user-authorized files
- Analyzing selected objects
- Generating and editing designs
- Writing documents
- Reviewing code
- Organizing information
- Summarizing research
- Suggesting creative directions
- Executing approved application tools
- Creating workflows
- Generating project plans
- Identifying inconsistencies
- Explaining decisions and limitations

Support multiple AI providers through a provider-agnostic architecture.

Consider local models and cloud models, configurable model routing, cost controls, context compression, response caching, structured tool calling, and project-specific memory.

The application must remain useful without AI connectivity.

AI-generated modifications should be previewable, reversible, and attributable.

Require explicit permission before destructive actions, external data transmission, unrestricted code execution, or consequential operations.

## 10. Universal Object Engine

This is a foundational architectural requirement.

Every item within the application should use a common object model or an interoperable object interface.

Examples:

- Document object
- Text object
- Image object
- Vector object
- Video object
- Audio object
- Code object
- Chart object
- 3D object
- Knowledge object
- Workflow object
- Live data object

Each object should support relevant properties such as:

- Unique identifier
- Object type
- Metadata
- Content reference
- Version history
- Relationships
- Permissions
- Rendering interface
- Editor compatibility
- Serialization
- Import/export capabilities

Design an event-driven architecture that allows objects to communicate across modules.

For example, a chart embedded in a presentation should optionally update when its source dataset changes.

Avoid forcing large binary assets directly into a universal JSON object.

## 11. Time Machine and Parallel Universe

Implement a version management system that supports:

- Automatic snapshots
- Named versions
- Undo/redo
- Project restoration
- Visual comparison
- Project branching
- Experimental versions
- Non-destructive editing
- Recovery from accidental changes

Create a feature called Parallel Universe that allows users to explore alternative versions of the same project independently.

Provide merging only where the underlying data format supports it reliably.

## 12. Automation Engine

Build an automation system using:

- Visual nodes
- Triggers
- Conditions
- Actions
- Variables
- Scheduled workflows
- Event-based workflows
- AI-assisted workflow creation
- Reusable workflow templates
- Execution logs
- Error recovery

Example:

When a new research document is added, extract authorized content, generate a summary, create relevant tags, update the project knowledge graph, and place a review card on the project canvas.

Automations must be inspectable, pausable, and permission-controlled.

## 13. Personal Asset Library

Build a centralized asset management system for:

- Images
- Icons
- Fonts
- Templates
- Documents
- Videos
- Audio
- 3D models
- Code snippets
- Design components
- Color palettes
- AI-generated assets

Support previews, metadata, smart folders, duplicate detection, semantic search, and references between projects.

Store asset provenance and licensing information where available.

Avoid unnecessary file duplication.

## 14. Extensibility and Plugin Architecture

Create a documented plugin system that enables developers to add:

- New editors
- New object types
- Canvas widgets
- AI tools
- Automation nodes
- Import/export formats
- Themes
- Integrations
- Custom commands

Plugins should declare capabilities and permissions.

Use isolated execution where practical, versioned APIs, and clear dependency management.

Do not allow untrusted plugins unrestricted access to the operating system or user files.

## 15. UI/UX Direction

Create a premium, futuristic, minimal, professional interface inspired by intelligent scientific workstations.

Combine:

- Modern desktop application design
- Subtle science-fiction aesthetics
- Modular panels
- Clean typography
- Smooth animations
- High information density
- Dark and light themes
- Customizable accent colors
- Optional transparent panels
- Accessible controls

Avoid excessive neon, distracting animations, unnecessary gradients, and decorative elements that reduce usability.

The user should feel powerful and creative, not overwhelmed.

Provide progressive disclosure so beginners can use basic tools while advanced users can access deeper capabilities.

## 16. Performance and Architecture Requirements

Evaluate suitable technology stacks rather than selecting one blindly.

Compare appropriate options for:

- Desktop application framework
- UI framework
- Canvas rendering
- Vector graphics
- Raster graphics
- 3D rendering
- Code editor
- Local database
- Full-text and semantic search
- File storage
- Background processing
- Plugin execution
- AI integration

Prioritize:

- Windows desktop support initially
- Local-first architecture
- Offline functionality
- Low idle resource consumption
- GPU acceleration when beneficial
- Lazy loading
- Virtualized rendering
- Incremental indexing
- Efficient caching
- Modular code
- Crash recovery
- Data portability
- Optional cloud synchronization

Avoid loading every editor and rendering engine simultaneously.

Use established open-source libraries when appropriate, after checking their licenses, maintenance status, security, and integration costs.

## 17. Security and Reliability

Include:

- Explicit permission boundaries
- Secure credential storage
- Local data ownership
- Sandboxed execution
- Input validation
- Safe file handling
- Backup and recovery
- Plugin permission management
- Protection against malicious embedded content
- Clear AI data-sharing controls

Never silently transmit private documents to external AI providers.

Do not claim features are complete unless they are implemented and tested.

## 18. Implementation Strategy

Do not attempt to implement every feature simultaneously.

Divide the project into:

### Phase 0 — Foundation

- Product architecture
- Technology selection
- Repository structure
- Universal Object Engine
- Storage model
- Plugin contracts

### Phase 1 — Working MVP

- Desktop shell
- Virtual workspaces
- Window management
- Infinite canvas
- Notes editor
- File and asset manager
- Project persistence
- Basic AI assistant
- Undo/redo
- Import/export
- Functional command palette

### Phase 2 — Creative Expansion

- Graphic editor
- Drawing tools
- Document editor
- Advanced asset management
- Knowledge graph
- Project versioning

### Phase 3 — Intelligent Workspace

- AI tool execution
- Semantic search
- Project memory
- Automation engine
- Cross-editor object synchronization

### Phase 4 — Advanced Labs

- 3D editor
- Code laboratory
- Multimedia tools
- Advanced plugins
- Parallel Universe project branching

### Phase 5 — Optimization and Release

- Performance testing
- Security testing
- Accessibility
- Recovery testing
- Packaging
- Documentation
- Installer creation

For every phase, define acceptance criteria and measurable completion conditions.

## 19. Your Required Deliverables

Before implementation, produce:

1. Product concept and identity.
2. Suggestions for additional high-value features.
3. Complete product requirements document.
4. Recommended architecture with alternatives and trade-offs.
5. Technology stack with justification.
6. Module dependency diagram.
7. Universal Object Engine specification.
8. Data storage and database design.
9. Workspace and window management architecture.
10. AI tool and permission architecture.
11. UI/UX system and screen layouts.
12. Repository and folder structure.
13. Implementation roadmap.
14. MVP feature prioritization.
15. Testing strategy.
16. Performance targets and measurement methods.
17. Security threat model.
18. Known limitations and technical risks.

Then progressively implement the working application if your environment supports software development.

Use actual functional components, not decorative placeholders disguised as completed features.

## 20. Engineering Rules

- Prefer simplicity over unnecessary complexity.
- Challenge weak assumptions.
- Reuse mature components.
- Avoid premature optimization.
- Avoid unnecessary frameworks and microservices.
- Keep modules independently testable.
- Preserve architectural extensibility.
- Test every meaningful feature.
- Never fabricate test results.
- Clearly distinguish implemented, experimental, planned, and unsupported capabilities.
- Document important engineering decisions.
- If a feature is impractical, propose a realistic alternative.
- Do not sacrifice the working MVP for speculative advanced functionality.

Think independently. Improve this specification wherever justified.

Do not treat the provided feature list as a maximum limit. Discover missing opportunities and propose innovative capabilities that improve the unified creative workflow.

Respond in Thai, while keeping technical terminology in English where appropriate.

Begin with a comprehensive product analysis, feature prioritization, architecture recommendation, and implementation strategy.