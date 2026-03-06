"""
Management command: seed_orgs
Usage: python manage.py seed_orgs [--analyze] [--program gsoc|c4gt|bsoc|esoc]

Seeds a comprehensive catalog of real open-source organizations participating
in GSoC, C4GT, BSoC, and ESoC programs, then optionally triggers live sync.
"""

from django.core.management.base import BaseCommand
from apps.repo_intel.models import Organization
from apps.repo_intel.tasks import analyze_organization

# ── GSoC Organizations ────────────────────────────────────────────────────────
GSOC_ORGS = [
    {
        "name": "Python Software Foundation",
        "github_org": "python",
        "description": "The official Python programming language organization. Umbrella for many Python sub-projects.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python"],
        "homepage_url": "https://www.python.org",
        "repo_url": "https://github.com/python/cpython",
    },
    {
        "name": "Django Software Foundation",
        "github_org": "django",
        "description": "The web framework for perfectionists with deadlines.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "django"],
        "homepage_url": "https://www.djangoproject.com",
        "repo_url": "https://github.com/django/django",
    },
    {
        "name": "NumFOCUS",
        "github_org": "numfocus",
        "description": "Open-code, better science. Umbrella for NumPy, Pandas, SciPy, Matplotlib, and more.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "data-science", "ml", "numpy", "pandas"],
        "homepage_url": "https://numfocus.org",
        "repo_url": "https://github.com/numfocus",
    },
    {
        "name": "SymPy",
        "github_org": "sympy",
        "description": "A Python library for symbolic mathematics.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "mathematics"],
        "homepage_url": "https://www.sympy.org",
        "repo_url": "https://github.com/sympy/sympy",
    },
    {
        "name": "scikit-learn",
        "github_org": "scikit-learn",
        "description": "Machine learning in Python. Simple and efficient tools for predictive data analysis.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "ml", "data-science"],
        "homepage_url": "https://scikit-learn.org",
        "repo_url": "https://github.com/scikit-learn/scikit-learn",
    },
    {
        "name": "MDAnalysis",
        "github_org": "MDAnalysis",
        "description": "Python library built on top of numpy and scipy for analysis of molecular dynamics simulations.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "scientific", "bioinformatics"],
        "homepage_url": "https://www.mdanalysis.org",
        "repo_url": "https://github.com/MDAnalysis/mdanalysis",
    },
    {
        "name": "TARDIS-SN",
        "github_org": "tardis-sn",
        "description": "A Monte Carlo code for simulating spectra of supernovae.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "scientific", "astrophysics"],
        "homepage_url": "https://tardis-sn.github.io",
        "repo_url": "https://github.com/tardis-sn/tardis",
    },
    {
        "name": "Matplotlib",
        "github_org": "matplotlib",
        "description": "Comprehensive library for creating static, animated, and interactive visualizations in Python.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "data-visualization"],
        "homepage_url": "https://matplotlib.org",
        "repo_url": "https://github.com/matplotlib/matplotlib",
    },
    {
        "name": "Zulip",
        "github_org": "zulip",
        "description": "Open-source team chat application. Combines the immediacy of Slack with the organization of email threads.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "javascript", "react", "django"],
        "homepage_url": "https://zulip.com",
        "repo_url": "https://github.com/zulip/zulip",
    },
    {
        "name": "GNOME Foundation",
        "github_org": "GNOME",
        "description": "GNOME is a free and open-source desktop environment for Linux and Unix.",
        "program_tags": ["gsoc"],
        "tech_tags": ["c", "python", "javascript", "gtk"],
        "homepage_url": "https://www.gnome.org",
        "repo_url": "https://gitlab.gnome.org/GNOME",
    },
    {
        "name": "KDE Community",
        "github_org": "KDE",
        "description": "International free software community that develops free and open-source software.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "qt", "python"],
        "homepage_url": "https://kde.org",
        "repo_url": "https://github.com/KDE",
    },
    {
        "name": "Mozilla",
        "github_org": "mozilla",
        "description": "The Mozilla Corporation builds Firefox and champions an open, accessible internet.",
        "program_tags": ["gsoc"],
        "tech_tags": ["javascript", "rust", "python"],
        "homepage_url": "https://www.mozilla.org",
        "repo_url": "https://github.com/mozilla/firefox",
    },
    {
        "name": "Apache Software Foundation",
        "github_org": "apache",
        "description": "The world's largest open source foundation. Hosts 200+ projects.",
        "program_tags": ["gsoc"],
        "tech_tags": ["java", "python", "scala"],
        "homepage_url": "https://apache.org",
        "repo_url": "https://github.com/apache",
    },
    {
        "name": "Wikimedia Foundation",
        "github_org": "wikimedia",
        "description": "Free knowledge for everyone. The foundation behind Wikipedia.",
        "program_tags": ["gsoc"],
        "tech_tags": ["php", "javascript", "react"],
        "homepage_url": "https://wikimediafoundation.org",
        "repo_url": "https://github.com/wikimedia",
    },
    {
        "name": "CERN-HSF",
        "github_org": "HSF",
        "description": "HEP Software Foundation. Software for high energy physics experiments.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "python", "ml", "javascript"],
        "homepage_url": "https://hepsoftwarefoundation.org",
        "repo_url": "https://github.com/HSF",
    },
    {
        "name": "Public Lab",
        "github_org": "publiclab",
        "description": "Open environmental science. Community & tools for environmental exploration.",
        "program_tags": ["gsoc"],
        "tech_tags": ["javascript", "ruby", "react"],
        "homepage_url": "https://publiclab.org",
        "repo_url": "https://github.com/publiclab/plots2",
    },
    {
        "name": "CircuitVerse",
        "github_org": "CircuitVerse",
        "description": "Free platform for digital logic circuit simulation.",
        "program_tags": ["gsoc"],
        "tech_tags": ["javascript", "react", "ruby"],
        "homepage_url": "https://circuitverse.org",
        "repo_url": "https://github.com/CircuitVerse/CircuitVerse",
    },
    {
        "name": "Postman Open Technologies",
        "github_org": "postmanlabs",
        "description": "Simplify each step of building an API and streamline collaboration.",
        "program_tags": ["gsoc"],
        "tech_tags": ["javascript", "node", "react"],
        "homepage_url": "https://www.postman.com",
        "repo_url": "https://github.com/postmanlabs",
    },
    {
        "name": "Sugar Labs",
        "github_org": "sugarlabs",
        "description": "Sugar is a learning software designed for children.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "javascript"],
        "homepage_url": "https://www.sugarlabs.org",
        "repo_url": "https://github.com/sugarlabs/sugar",
    },
    {
        "name": "OpenMRS",
        "github_org": "openmrs",
        "description": "Open-source medical records system for low-resource environments.",
        "program_tags": ["gsoc"],
        "tech_tags": ["java", "javascript", "react"],
        "homepage_url": "https://openmrs.org",
        "repo_url": "https://github.com/openmrs/openmrs-core",
    },
    {
        "name": "Jenkins",
        "github_org": "jenkinsci",
        "description": "Open-source automation server. Helps automate the building, testing, and deploying of software.",
        "program_tags": ["gsoc"],
        "tech_tags": ["java", "javascript", "groovy"],
        "homepage_url": "https://www.jenkins.io",
        "repo_url": "https://github.com/jenkinsci/jenkins",
    },
    {
        "name": "Drupal Association",
        "github_org": "drupal",
        "description": "Open-source content management platform powering millions of websites.",
        "program_tags": ["gsoc"],
        "tech_tags": ["php", "javascript"],
        "homepage_url": "https://www.drupal.org",
        "repo_url": "https://github.com/drupal/drupal",
    },
    {
        "name": "WordPress",
        "github_org": "WordPress",
        "description": "Open-source software you can use to create a beautiful website, blog, or app.",
        "program_tags": ["gsoc"],
        "tech_tags": ["php", "javascript"],
        "homepage_url": "https://wordpress.org",
        "repo_url": "https://github.com/WordPress/WordPress",
    },
    {
        "name": "LibreOffice",
        "github_org": "LibreOffice",
        "description": "Free and powerful office suite.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "java", "python"],
        "homepage_url": "https://www.libreoffice.org",
        "repo_url": "https://github.com/LibreOffice/core",
    },
    {
        "name": "Inkscape",
        "github_org": "inkscape",
        "description": "Open-source vector graphics editor.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "python"],
        "homepage_url": "https://inkscape.org",
        "repo_url": "https://gitlab.com/inkscape/inkscape",
    },
    {
        "name": "FFmpeg",
        "github_org": "FFmpeg",
        "description": "A complete, cross-platform solution to record, convert and stream audio and video.",
        "program_tags": ["gsoc"],
        "tech_tags": ["c", "cpp"],
        "homepage_url": "https://ffmpeg.org",
        "repo_url": "https://github.com/FFmpeg/FFmpeg",
    },
    {
        "name": "FOSSology",
        "github_org": "fossology",
        "description": "Open source license compliance software system.",
        "program_tags": ["gsoc"],
        "tech_tags": ["php", "c", "python"],
        "homepage_url": "https://www.fossology.org",
        "repo_url": "https://github.com/fossology/fossology",
    },
    {
        "name": "NetworkX",
        "github_org": "networkx",
        "description": "Python package for the study of complex networks.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "data-science"],
        "homepage_url": "https://networkx.org",
        "repo_url": "https://github.com/networkx/networkx",
    },
    {
        "name": "Apertium",
        "github_org": "apertium",
        "description": "Free/open-source machine translation platform.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "python", "nlp"],
        "homepage_url": "https://www.apertium.org",
        "repo_url": "https://github.com/apertium/apertium",
    },
    {
        "name": "BRL-CAD",
        "github_org": "BRL-CAD",
        "description": "Open-source solid modeling system including ray tracing support.",
        "program_tags": ["gsoc"],
        "tech_tags": ["c", "cpp", "tcl"],
        "homepage_url": "https://brlcad.org",
        "repo_url": "https://github.com/BRL-CAD/brlcad",
    },
    {
        "name": "Ceph Foundation",
        "github_org": "ceph",
        "description": "Distributed storage system that provides object, block, and file storage in one platform.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "python"],
        "homepage_url": "https://ceph.io",
        "repo_url": "https://github.com/ceph/ceph",
    },
    {
        "name": "Kiwi TCMS",
        "github_org": "kiwitcms",
        "description": "Open-source test case management system.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "javascript", "django"],
        "homepage_url": "https://kiwitcms.org",
        "repo_url": "https://github.com/kiwitcms/Kiwi",
    },
    {
        "name": "Liquid Galaxy",
        "github_org": "LiquidGalaxy",
        "description": "Cluster of computers running Google Earth for immersive visualization.",
        "program_tags": ["gsoc"],
        "tech_tags": ["android", "flutter", "javascript"],
        "homepage_url": "https://www.liquidgalaxy.eu",
        "repo_url": "https://github.com/LiquidGalaxy/liquid-galaxy",
    },
    {
        "name": "Mixxx",
        "github_org": "mixxxdj",
        "description": "Free DJ software with support for a wide range of hardware controllers.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "python"],
        "homepage_url": "https://mixxx.org",
        "repo_url": "https://github.com/mixxxdj/mixxx",
    },
    {
        "name": "Open Food Facts",
        "github_org": "openfoodfacts",
        "description": "Free, open, collaborative database of food products.",
        "program_tags": ["gsoc"],
        "tech_tags": ["javascript", "python", "react"],
        "homepage_url": "https://world.openfoodfacts.org",
        "repo_url": "https://github.com/openfoodfacts/openfoodfacts-server",
    },
    {
        "name": "Joomla",
        "github_org": "joomla",
        "description": "Powerful content management system (CMS).",
        "program_tags": ["gsoc"],
        "tech_tags": ["php", "javascript"],
        "homepage_url": "https://www.joomla.org",
        "repo_url": "https://github.com/joomla/joomla-cms",
    },
    {
        "name": "Meson Build System",
        "github_org": "mesonbuild",
        "description": "An open-source build system meant to be both extremely fast and user friendly.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python"],
        "homepage_url": "https://mesonbuild.com",
        "repo_url": "https://github.com/mesonbuild/meson",
    },
    {
        "name": "AsyncAPI Initiative",
        "github_org": "asyncapi",
        "description": "Open source tools to easily build and maintain async APIs.",
        "program_tags": ["gsoc"],
        "tech_tags": ["javascript", "node", "typescript"],
        "homepage_url": "https://www.asyncapi.com",
        "repo_url": "https://github.com/asyncapi/spec",
    },
    {
        "name": "OSGeo Foundation",
        "github_org": "OSGeo",
        "description": "Supports geospatial open-source projects like QGIS, GDAL, GeoServer.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "cpp", "java"],
        "homepage_url": "https://www.osgeo.org",
        "repo_url": "https://github.com/OSGeo",
    },
    {
        "name": "The Mifos Initiative",
        "github_org": "mifos",
        "description": "Technology platform for microfinance institutions.",
        "program_tags": ["gsoc"],
        "tech_tags": ["java", "javascript", "angular"],
        "homepage_url": "https://mifos.org",
        "repo_url": "https://github.com/mifos/fineract-cn-demo-server",
    },
    {
        "name": "Red Hen Lab",
        "github_org": "RedHenLab",
        "description": "International research collaboratory for studying multimodal communication.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "ml", "nlp"],
        "homepage_url": "https://www.redhenlab.org",
        "repo_url": "https://github.com/RedHenLab",
    },
    {
        "name": "Pitivi",
        "github_org": "pitivi",
        "description": "Free video editor and the GStreamer multimedia framework.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "gtk"],
        "homepage_url": "https://www.pitivi.org",
        "repo_url": "https://github.com/pitivi/pitivi",
    },
    {
        "name": "Hydra Ecosystem",
        "github_org": "HydraEcosystem",
        "description": "Builds tools for smarter Web APIs using the Hydra W3C draft.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "javascript"],
        "homepage_url": "https://www.hydra-cg.com",
        "repo_url": "https://github.com/HydraEcosystem/hydra-python-core",
    },
    {
        "name": "FreeCAD",
        "github_org": "FreeCAD",
        "description": "Open-source parametric 3D modeler for engineering and product design.",
        "program_tags": ["gsoc"],
        "tech_tags": ["cpp", "python"],
        "homepage_url": "https://www.freecad.org",
        "repo_url": "https://github.com/FreeCAD/FreeCAD",
    },
    {
        "name": "Statsmodels",
        "github_org": "statsmodels",
        "description": "Statistical models, hypothesis tests, and data exploration in Python.",
        "program_tags": ["gsoc"],
        "tech_tags": ["python", "statistics", "data-science"],
        "homepage_url": "https://www.statsmodels.org",
        "repo_url": "https://github.com/statsmodels/statsmodels",
    },
]

# ── C4GT Organizations ─────────────────────────────────────────────────────────
C4GT_ORGS = [
    {
        "name": "Samagra Govtech",
        "github_org": "Samagra-Govtech",
        "description": "Technology solutions to improve governance in India.",
        "program_tags": ["c4gt"],
        "tech_tags": ["javascript", "node", "react", "typescript"],
        "homepage_url": "https://samagragovernance.in",
        "repo_url": "https://github.com/Samagra-Govtech",
    },
    {
        "name": "Beckn Protocol Foundation",
        "github_org": "beckn",
        "description": "Open, interoperable protocol for building decentralised digital commerce networks.",
        "program_tags": ["c4gt"],
        "tech_tags": ["node", "javascript", "typescript"],
        "homepage_url": "https://becknprotocol.io",
        "repo_url": "https://github.com/beckn/protocol-specifications",
    },
    {
        "name": "eGov Foundation (DIGIT)",
        "github_org": "egovernments",
        "description": "Open source platform for governance — used by several Indian state governments.",
        "program_tags": ["c4gt"],
        "tech_tags": ["java", "javascript", "react"],
        "homepage_url": "https://egov.org.in",
        "repo_url": "https://github.com/egovernments/Digit-Core",
    },
    {
        "name": "OpenG2P",
        "github_org": "OpenG2P",
        "description": "Open-source platform for social protection programs and government-to-person payments.",
        "program_tags": ["c4gt"],
        "tech_tags": ["python", "javascript", "odoo"],
        "homepage_url": "https://openg2p.org",
        "repo_url": "https://github.com/OpenG2P/openg2p-program",
    },
    {
        "name": "Sunbird EdTech",
        "github_org": "Sunbird-Ed",
        "description": "Open-source ed-tech platform powering India's DIKSHA.",
        "program_tags": ["c4gt"],
        "tech_tags": ["javascript", "angular", "node"],
        "homepage_url": "https://www.sunbird.org",
        "repo_url": "https://github.com/Sunbird-Ed/SunbirdEd-portal",
    },
    {
        "name": "Nammayatri",
        "github_org": "nammayatri",
        "description": "Open mobility platform for auto-rickshaws and taxis, built on Beckn protocol.",
        "program_tags": ["c4gt"],
        "tech_tags": ["haskell", "purescript", "javascript"],
        "homepage_url": "https://nammayatri.in",
        "repo_url": "https://github.com/nammayatri/nammayatri",
    },
    {
        "name": "iSPIRT Foundation",
        "github_org": "iSPIRT",
        "description": "India Software Product Industry Round Table. Builds public digital infrastructure.",
        "program_tags": ["c4gt"],
        "tech_tags": ["java", "javascript", "python"],
        "homepage_url": "https://ispirt.in",
        "repo_url": "https://github.com/iSPIRT",
    },
    {
        "name": "Dhiway Networks",
        "github_org": "dhiway",
        "description": "Building infrastructure for trusted data exchange using blockchain.",
        "program_tags": ["c4gt"],
        "tech_tags": ["rust", "javascript", "typescript"],
        "homepage_url": "https://dhiway.com",
        "repo_url": "https://github.com/dhiway/cord",
    },
    {
        "name": "PUCAR (Court Records)",
        "github_org": "pucar-India",
        "description": "Open-source court record management system for Indian judiciary.",
        "program_tags": ["c4gt"],
        "tech_tags": ["java", "javascript", "react"],
        "homepage_url": "https://pucar.org",
        "repo_url": "https://github.com/pucar-India",
    },
    {
        "name": "Sunbird RC (Registry & Credentials)",
        "github_org": "Sunbird-RC-Core",
        "description": "Open-source software for creating electronic registries and verifiable credentials.",
        "program_tags": ["c4gt"],
        "tech_tags": ["java", "javascript"],
        "homepage_url": "https://sunbird.org/explore/sunbird-rc",
        "repo_url": "https://github.com/Sunbird-RC-Core/sunbird-rc-core",
    },
]

# ── BSoC Organizations (Bitgrit Summer of Code) ────────────────────────────────
BSOC_ORGS = [
    {
        "name": "OpenMined",
        "github_org": "OpenMined",
        "description": "Open-source community focused on privacy-preserving machine learning.",
        "program_tags": ["bsoc"],
        "tech_tags": ["python", "ml", "privacy"],
        "homepage_url": "https://www.openmined.org",
        "repo_url": "https://github.com/OpenMined/PySyft",
    },
    {
        "name": "Flower Labs",
        "github_org": "adap",
        "description": "A friendly federated learning framework.",
        "program_tags": ["bsoc"],
        "tech_tags": ["python", "ml", "federated-learning"],
        "homepage_url": "https://flower.ai",
        "repo_url": "https://github.com/adap/flower",
    },
    {
        "name": "Diffgram",
        "github_org": "diffgram",
        "description": "Training data platform and annotation tool for ML.",
        "program_tags": ["bsoc"],
        "tech_tags": ["python", "javascript", "ml"],
        "homepage_url": "https://diffgram.com",
        "repo_url": "https://github.com/diffgram/diffgram",
    },
]

# ── ESoC Organizations (Enterprise Summer of Code / Edge & SoC programs) ───────
ESOC_ORGS = [
    {
        "name": "OpenTelemetry",
        "github_org": "open-telemetry",
        "description": "High-quality, ubiquitous, and portable telemetry to enable effective observability.",
        "program_tags": ["esoc"],
        "tech_tags": ["go", "java", "python", "javascript"],
        "homepage_url": "https://opentelemetry.io",
        "repo_url": "https://github.com/open-telemetry/opentelemetry-specification",
    },
    {
        "name": "CNCF (Cloud Native Computing Foundation)",
        "github_org": "cncf",
        "description": "Open source software foundation dedicated to making cloud native computing universal.",
        "program_tags": ["esoc"],
        "tech_tags": ["go", "kubernetes", "cloud"],
        "homepage_url": "https://www.cncf.io",
        "repo_url": "https://github.com/cncf/landscape",
    },
    {
        "name": "AnitaB.org Open Source",
        "github_org": "anitab-org",
        "description": "Supporting women in technology. Community mentorship and open-source projects.",
        "program_tags": ["esoc"],
        "tech_tags": ["python", "javascript", "react"],
        "homepage_url": "https://anitab.org",
        "repo_url": "https://github.com/anitab-org/mentorship-backend",
    },
    {
        "name": "Layer5 (Service Mesh)",
        "github_org": "layer5io",
        "description": "Cloud-native management plane for service meshes.",
        "program_tags": ["esoc"],
        "tech_tags": ["go", "javascript", "react"],
        "homepage_url": "https://layer5.io",
        "repo_url": "https://github.com/layer5io/meshery",
    },
    {
        "name": "Meshery",
        "github_org": "meshery",
        "description": "The cloud native manager. Lifecycle management of cloud native infrastructure.",
        "program_tags": ["esoc", "gsoc"],
        "tech_tags": ["go", "javascript", "react"],
        "homepage_url": "https://meshery.io",
        "repo_url": "https://github.com/meshery/meshery",
    },
    {
        "name": "Keptn",
        "github_org": "keptn",
        "description": "Cloud-native application lifecycle orchestration for Kubernetes.",
        "program_tags": ["esoc"],
        "tech_tags": ["go", "javascript", "kubernetes"],
        "homepage_url": "https://keptn.sh",
        "repo_url": "https://github.com/keptn/keptn",
    },
    {
        "name": "In-Toto",
        "github_org": "in-toto",
        "description": "Framework to protect the supply chain integrity of software.",
        "program_tags": ["esoc"],
        "tech_tags": ["python", "go", "security"],
        "homepage_url": "https://in-toto.io",
        "repo_url": "https://github.com/in-toto/in-toto",
    },
]

# ── Multi-program orgs ────────────────────────────────────────────────────────
MULTI_ORGS = [
    {
        "name": "Open Source Initiative",
        "github_org": "OpenSourceOrg",
        "description": "Non-profit organization to educate and advocate for open source principles.",
        "program_tags": ["gsoc", "c4gt"],
        "tech_tags": ["javascript", "python"],
        "homepage_url": "https://opensource.org",
        "repo_url": "https://github.com/OpenSourceOrg",
    },
]

ALL_SEED_ORGS = GSOC_ORGS + C4GT_ORGS + BSOC_ORGS + ESOC_ORGS + MULTI_ORGS


class Command(BaseCommand):
    help = "Seed the database with a comprehensive catalog of open-source program organizations"

    def add_arguments(self, parser):
        parser.add_argument(
            "--analyze", action="store_true",
            help="Trigger async Repo-Intel analysis after seeding (requires Celery)",
        )
        parser.add_argument(
            "--program", type=str, default=None,
            choices=["gsoc", "c4gt", "bsoc", "esoc"],
            help="Seed only organizations for a specific program",
        )

    def handle(self, *args, **options):
        program_filter = options.get("program")

        if program_filter:
            orgs_to_seed = [o for o in ALL_SEED_ORGS if program_filter in o["program_tags"]]
            self.stdout.write(f"Seeding {len(orgs_to_seed)} orgs for program: {program_filter.upper()}")
        else:
            orgs_to_seed = ALL_SEED_ORGS
            self.stdout.write(f"Seeding {len(orgs_to_seed)} organizations across all programs…")

        created = updated = 0
        for data in orgs_to_seed:
            org, was_created = Organization.objects.update_or_create(
                github_org=data["github_org"],
                defaults={k: v for k, v in data.items() if k != "github_org"},
            )
            if was_created:
                created += 1
                self.stdout.write(self.style.SUCCESS(f"  ✔ Created  {org.name}"))
            else:
                updated += 1
                self.stdout.write(f"  ↻ Updated  {org.name}")

            if options["analyze"]:
                analyze_organization.delay(str(org.id))
                self.stdout.write(self.style.WARNING(f"    ↑ Analysis queued for {org.name}"))

        programs_represented = {}
        for o in orgs_to_seed:
            for p in o["program_tags"]:
                programs_represented[p] = programs_represented.get(p, 0) + 1

        self.stdout.write("\n" + self.style.SUCCESS("─" * 50))
        self.stdout.write(self.style.SUCCESS(
            f"Done! {created} created, {updated} updated  (total: {created + updated})"
        ))
        for prog, count in sorted(programs_represented.items()):
            self.stdout.write(f"  {prog.upper():<6} {count} orgs")
        self.stdout.write(self.style.SUCCESS("─" * 50))
        self.stdout.write(self.style.WARNING(
            "Next step: python manage.py sync_orgs  ← fetches live GitHub data for all orgs"
        ))
