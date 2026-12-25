% SOURCE — you own this file. Edit freely, by hand or by agent.
% Intro Options
\ProvidesClass{deedy-resume-openfont}[2014/04/30 CV class]
\NeedsTeXFormat{LaTeX2e}
\DeclareOption{print}{\def\@cv@print{}}
\DeclareOption*{%
  \PassOptionsToClass{\CurrentOption}{article}
}
\ProcessOptions\relax
\LoadClass{article}

% Package Imports
\usepackage[hmargin=1.25cm, vmargin=0.75cm]{geometry}
\usepackage[hidelinks]{hyperref}

% Publications
\usepackage{cite}
\renewcommand\refname{\vskip -1.5cm}

% Yili's visual system (cv/visual-preference/): ink text on paper, Albert Sans for text,
% Source Serif 4 for the name and section headings, IBM Plex Mono for numbers, and the lichen
% accent only in the rule under the name and the stop after it. The fonts load from fonts/
% beside this class (vp-brand-fonts.sty). The colour names below are the ones the generated
% partials and older templates already use, now mapped onto the system's tokens.
\usepackage[usenames,dvipsnames]{xcolor}
\usepackage{vp-brand-fonts} % loads visual-preference.sty, then the brand fonts
\colorlet{date}{vpmuted}
\colorlet{primary}{vpink}
\colorlet{headings}{vpink}
\colorlet{subheadings}{vpink}
\linespread{1.0}
\setlength{\parindent}{0pt}

% Date command
\usepackage[absolute]{textpos}
\usepackage[UKenglish]{isodate}
\setlength{\TPHorizModule}{1mm}
\setlength{\TPVertModule}{1mm}
\newcommand{\lastupdated}{\begin{textblock}{60}(143.4,5)
\raggedleft\color{vpmuted}\fontsize{7.5pt}{9pt}\selectfont
Last updated \today
\end{textblock}}

% Name command (kept for templates that call it): name in the serif, the lichen stop after
% it, then a muted subtitle and the lichen rule.
\newcommand{\namesection}[3]{
\raggedright{\vpserif\fontsize{30pt}{36pt}\selectfont #1 #2\vpstop}\\[4pt]
{\color{vpmuted}\fontsize{10pt}{13pt}\selectfont #3}
\vprule
\vspace{-6pt}
}

% Section seperators 
\usepackage{titlesec}
\titlespacing{\section}{0pt}{0pt}{2pt}
\titlespacing{\subsection}{0pt}{0pt}{0pt}
\newcommand{\sectionsep}{\vspace{7pt}}

% Section headings: the serif, ink, sentence case as written in ONE-PAGE.tex.
\titleformat{\section}{\color{vpink}\vpserif\fontsize{14pt}{17pt}\selectfont\bfseries\raggedright}{}{0em}{}

% Subheadings: Albert Sans SemiBold.
\titleformat{\subsection}{\color{vpink}\fontsize{10.5pt}{13pt}\selectfont\bfseries}{}{0em}{}

\newcommand{\runsubsection}[1]{%
{\color{vpink}\fontsize{10.5pt}{13pt}\selectfont\bfseries #1} \normalfont}

% Descriptors: the employer or degree, in the medium cut.
\newcommand{\descript}[1]{%
{\color{vpink}\raggedright\vpmedium\fontsize{10pt}{12.5pt}\selectfont #1\\} \normalfont}

% Location and dates: muted.
\newcommand{\location}[1]{%
{\color{vpmuted}\raggedright\fontsize{9pt}{11pt}\selectfont #1\\} \normalfont}

% Bullet Lists with fewer gaps command
\newenvironment{tightemize}{
\vspace{-\topsep}\begin{itemize}\raggedright\itemsep1pt \parskip0pt \parsep0pt}
{\end{itemize}\vspace{-\topsep}}

