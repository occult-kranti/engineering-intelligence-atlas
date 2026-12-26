"""Print edition. Page references are internal links and resource titles are web links."""
import os, math
from pathlib import Path
from collections import Counter
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit

def render(data,out):
    path=Path(os.getenv("DEJAVU_DIR","/usr/share/fonts/truetype/dejavu"))
    for f,s in [('R','DejaVuSans'),('B','DejaVuSans-Bold'),('S','DejaVuSerif')]:
        fm.registerFont(TTFont(f,str(path/(s+'.ttf'))))
    W,H=612,858
    c=Canvas(str(out),pagesize=(W,H),pageCompression=1,invariant=1)
    c.setTitle("Employees Zero to PhD | Daftar coursework")
    c.setAuthor("Daftar / Learning & research")
    ink='#132F39';green='#096353';muted='#44616A';mint='#92F2CA';paper='#FCFCF8';tint='#E8F4EF';line='#CFDDDA';orange='#FFBA75'
    d=data['groups'];routes=data['routes'];labs=data['studios']
    schools=list(dict.fromkeys(g['school'] for g in d))
    refs={f['id']:(i,j,a,f) for i,a in enumerate(d,1) for j,f in enumerate(a['fields'],1)}
    ls={a['fieldId']:i for i,a in enumerate(labs,1)}
    def rect(x,y,w,h,color):
        c.setFillColor(HexColor(color));c.rect(x,H-y-h,w,h,stroke=0,fill=1)
    def rule(y,x=38,w=536,color=line):rect(x,y,w,.75,color)
    def t(x,y,s,z=10,font='R',color=ink,w=None,right=False):
        if w:z=min(z,w/max(1,fm.stringWidth(s,font,1)))
        assert z>=6.5,(s,z)
        c.setFont(font,z);c.setFillColor(HexColor(color))
        fn=c.drawRightString if right else c.drawString
        fn(x,H-y,s)
    def para(x,y,s,w=530,z=10,l=14,color=ink,font='R'):
        for a in simpleSplit(s,font,z,w):
            t(x,y,a,z,font,color);y+=l
        return y
    def link(x,y,w,h,k):
        target=(x,H-y-h,x+w,H-y)
        if k.startswith('https://'):c.linkURL(k,target,relative=0,thickness=0)
        else:c.linkRect('',k,target,relative=0,thickness=0)
    def start(section,key,title=None):
        rect(0,0,W,H,paper);c.bookmarkPage(key)
        if title:c.addOutlineEntry(title,key,0)
        t(38,33,'DAFTAR    /    EMPLOYEES ZERO TO PHD',8.2,'B',green)
        t(574,33,section.upper(),8.2,'B',muted,262,True);rule(47)
        rule(813);t(38,833,'CONTENTS',8,'B',green);link(34,817,69,24,'contents')
        t(124,833,'STUDIOS',8,'B',green);link(120,817,65,24,'studios')
        t(205,833,'ASSIGNMENTS',8,'B',green);link(201,817,84,24,'routes1')
        t(574,833,'%03d'%c.getPageNumber(),9,'B',ink,None,True)
    def heading(a,b):
        t(38,79,a.upper(),9,'B',green);t(38,119,b,27,'S',ink,536)
    def block(y,h,body):
        t(38,y,h,14,'B',ink)
        return para(38,y+23,body,529,10.7,15.5,muted)
    def band(y,s):
        rect(38,y,536,40,tint);t(52,y+25,s,10,'B',green,504)
    def row(y,labels):
        for n,(h,b) in enumerate(labels):
            x=38+186*n
            rect(x,y,164,70,ink if n==0 else tint)
            t(x+10,y+21,h,10,'B',mint if n==0 else green,148)
            assert para(x+10,y+40,b,145,8.6,11,paper if n==0 else ink)<=y+73
            if n<2:
                t(x+167,y+40,'→',14,'B',green)
    # Front matter
    rect(0,0,W,H,ink);c.bookmarkPage("cover")
    t(42,62,"DAFTAR     /     LEARNING  &  RESEARCH",10,"B",mint)
    t(570,62,"01    /    DEC 2026",9,"B",paper,None,True)
    rule(87,42,528,'#43616B')
    t(39,193,'Employees',59,'S',paper)
    t(39,268,'Zero to PhD',63,'S',mint)
    t(43,320,'A field guide to practice and independent inquiry',17,'R',paper)
    # A 3 × 3 × 3 branching motif
    for i in range(3):
        for j in range(3):
            x=60+178*i+47*j
            for k in range(3):
                c.setStrokeColor(HexColor('#64978D'));c.setLineWidth(1)
                c.line(x,H-519,x+(k-1)*14,H-441)
                c.setFillColor(HexColor([paper,mint,orange][i]));c.circle(x+(k-1)*14,H-441,4,stroke=0,fill=1)
            c.line(x,H-519,107+178*i,H-588)
            c.setFillColor(HexColor(mint));c.circle(x,H-519,5,fill=1,stroke=0)
        c.setFillColor(HexColor([paper,mint,orange][i]));c.circle(107+178*i,H-588,9,fill=1,stroke=0)
    rule(644,42,528,'#43616B')
    for i,(n,label) in enumerate([("297","PATHWAYS"),("24","WORKED LESSONS"),("313","DAFTAR ROUTES")]):
        t(43+i*180,704,n,33,'S',paper);t(44+i*180,728,label,9,'B',mint)
    t(43,808,"Independent study guide   /   No academic credit or degree is awarded.",9,'R',paper)
    c.showPage()
    start('Orientation','contents','Contents');heading('01   /   How to navigate','Choose a starting point')
    para(38,151,"Start with a school or use the assignment index to find a suggested first lesson. Select a row to jump there. Each field has a two-part number. The first part identifies its subject group and the second identifies one of three pathways.",536,10.5,15,muted)
    for n,(label,key,page) in enumerate([('Learning map and assessment','path',3),('How to defend a contribution','assessment',4),('Daftar integration proposal','backend',5)]+[(s,'g'+str(i*9+1),6+i*9) for i,s in enumerate(schools)]+[("Worked lessons and studio index","studios",105),("Daftar assignment index","routes1",130),("Sources, scope and maintenance","sources",146)]):
        y=224+n*33
        t(38,y,str(n-2).zfill(2) if 3<=n<14 else '—',9,'B',green);t(82,y,label,11,'B' if n<3 or n>=14 else 'R',ink);t(571,y,str(page),10,'B',green,None,True);rule(y+10);link(38,y-19,536,30,key)
    c.showPage()
    start('Learning map','path','Learning map');heading('02   /   Structure','From first exercise to inquiry')
    block(164,'Choose one problem you can inspect','A designer might ask why a dashboard card wraps too early. A physicist might ask how a vibrating system loses energy. Keep the question small enough to test and choose a neighboring discipline that could challenge your first explanation.')
    row(251,[('11 schools','Choose a domain and one of its 3 departments.'),('33 departments','Each contains 3 related subject groups.'),('99 subject groups','Each has 3 pathways, each with 3 subtopics.')])
    block(363,'Work through the three levels','Read the opening concept and follow a course segment. Make a small artifact and ask a peer to reproduce one decision. Move to a research question after you can explain why the example works and when it fails.')
    row(445,[('01   Foundation','Explain the principle in your own words.'),('02   Practice','Build an example and check it independently.'),('03   Research','Compare explanations and defend a conclusion.')])
    block(562,'Build a coherent program','Pick one primary pathway, one supporting method and one contrasting application. For example, combine Figma layout, accessible interaction and a controlled comparison. Keep the same project across all three so the second and third perspectives can expose mistakes in the first.')
    block(683,'Keep a study record','Record the question, readings, software versions, settings, artifact, review and open issues. Prefer a reproducible example over a screenshot alone. If you already have equivalent work, ask for a review against the same criteria.')
    c.showPage()
    start('Assessment','assessment','Research and assessment');heading('03   /   Evidence','Defend a contribution')
    for i,(h,p) in enumerate([
        ('1    Frame the question','Write a claim that could be wrong. Identify the closest prior work and say what remains unknown. For an art project, identify the audience, visual decision and alternative interpretation. For mathematics, state assumptions and the exact proposition.'),
        ('2    Select evidence before collecting it','Choose a comparison, record inclusion rules and define success. For a system, report workloads and tail behavior. For a proof, try boundary cases and show which hypothesis each step uses. For an interpretation, include a source that challenges it.'),
        ('3    Produce a result someone can inspect','Submit the artifact, derivation or annotated portfolio with source permissions, a revision identifier and a record of failed attempts. Keep observed results separate from teaching examples. A new tool alone does not establish an original contribution.'),
        ('4    Invite a skeptical review','A reviewer attempts a reproduction or a counterexample. Record the strongest disagreement, correct the work and describe what you would retract. A sensitive or high-consequence project requires an appropriately qualified supervisor.'),
        ('5    Decide what the work supports','Review accuracy, method, reproducibility and limits separately. For each dimension assign missing, partial, demonstrated or independently reproduced. Return incomplete work for revision. A publishable claim needs field-specific external review.')]):
        block(166+i*115,h,p)
    band(742,'Final packet    /    Question  +  baseline  +  evidence  +  critique  +  revision')
    c.showPage()
    start('Integration proposal','backend','Proposed backend');heading('04   /   Proposed architecture','Shared knowledge, private evidence')
    row(151,[('Git branch','Review content changes and pin a commit.'),('Catalog import','Validate identifiers and reuse identical objects.'),('Release pin','An owner selects a sealed catalog version.')])
    row(237,[('Assignment','Suggest a field for a role or approved task.'),('Submission','Attach a private reference and task revision.'),('Review','A different authorized reviewer decides.')])
    block(348,'Separate what changes at different speeds','Publish readings, examples and public role definitions in Git. Store individual enrollment, evidence and review decisions within the workspace. Keep the task owner in Daftar. Selecting a lesson never transfers a task or changes permissions.')
    block(459,'Handle disagreement without a silent overwrite','Each request includes a unique key and expected revision. A replay returns the original receipt when the request matches. Conflicting data requires reconciliation. If a task moves to another panel, recheck access and request a new review.')
    block(569,'Give Donna the minimum context','The learner can share a short approved handoff containing the field, release, next step and evidence reference. A separate opt-in is needed for model use. A withdrawn permission or changed task invalidates a draft. Keep raw notes and private artifacts out of Git.')
    block(682,'Pilot before adoption','Start with an opt-in office. Measure duplicate events, stale reviews, cache behavior and time spent finding a lesson. Re-pin the prior release if necessary. The course reader operates independently of this proposed backend.')
    c.showPage()
    for i,a in enumerate(d,1):
        start(a['school'],'g'+str(i),a['school'] if i%9==1 else None)
        t(38,72,'GROUP %02d     /     %s'%(i,a['department'].upper()),8.7,'B',green,532)
        t(38,104,a['group'],23,'S',ink,533)
        for j,f in enumerate(a['fields'],1):
            y=123+(j-1)*178
            rule(y);t(38,y+23,'%02d.%d'%(i,j),10,'B',green);t(99,y+23,f['name'],14.5,'B',ink,382)
            t(99,y+40,f['role']+'   /   '+'  ·  '.join(f['tools']),9,'R',muted,466)
            if f['id'] in ls:
                k=ls[f['id']];t(573,y+22,'LAB %02d  →'%k,8.2,'B',green,None,True);link(494,y+4,80,26,'lab'+str(k))
            t(99,y+55,'   →   '.join(f['topics']),8.8,'B',green,471)
            yy=y+72
            for name,lab in [('foundation','Learn'),('practice','Practice'),('research','Investigate'),('sample','Example'),('check','Check')]:
                t(38,yy,lab,8.3,'B',green if name!='check' else ink)
                yy=para(99,yy,f[name],472,9.1,10.8)+2.3
            assert yy<=y+184,(i,j,yy-y)
        rect(38,660,536,136,tint);t(49,678,'READING PAIR     /     SHARED ACROSS THIS GROUP',8.4,'B',green)
        for j,b in enumerate(a['books']):t(49,695+j*14,b,8.6,'R',ink,516)
        rule(719,49,514,'#B6D6C9')
        for j,(key,label) in enumerate([('course','Study'),('repo','GitHub'),('docs','Guide'),('related','Source')]):
            if key not in a:continue
            y=736+j*15;t(49,y,label,8.2,'B',muted);t(112,y,a[key]['title']+'  ↗',8.7,'B',green,448);link(107,y-11,455,14,a[key]['url'])
        c.showPage()
    assert c.getPageNumber()==105
    start('Studio index','studios','24 worked lessons');heading('05   /   Workshops','Choose a worked lesson')
    for i,s in enumerate(labs,1):
        y=157+26*(i-1)
        t(38,y,'%02d'%i,9,'B',green);t(78,y,s['title'],10,'R',ink,453);t(574,y,str(105+i),9,'B',green,None,True);rule(y+7);link(38,y-15,535,24,'lab'+str(i))
    c.showPage()
    for i,s in enumerate(labs,1):
        n,j,a,f=refs[s['fieldId']]
        start(a['school'],'lab'+str(i))
        heading('Studio %02d    /    %s'%(i,f['name']),s['title'])
        y=161
        for h,k in [('Core idea','concept'),('Worked example','worked'),('Try it','lab'),('Common mistake','pitfall'),('Defend the result','defense')]:
            t(38,y,h,12.2,'B',green)
            y=para(38,y+21,s[k],529,10.4,14.5)+24
        assert y<790,(s['title'],y)
        band(760,'Return to %02d.%d     /     %s    ·    Books, code and guides   →'%(n,j,a['group']));link(38,760,536,40,'g'+str(n));c.showPage()
    assert c.getPageNumber()==130
    for page in range(math.ceil(len(routes)/20)):
        start('Assignment index','routes'+str(page+1),'Assignment index' if page==0 else None)
        heading('06   /   Suggested starting points','Daftar assignments   /   %02d'%(page+1))
        t(38,142,'Public definitions and example positions. Select a row to open the matching group.',9,'R',muted)
        for n,r in enumerate(routes[page*20:(page+1)*20]):
            i,j,a,f=refs[r['fieldId']];y=171+n*32
            t(38,y,r['kind'].upper(),7.3,'B',green,78);t(122,y,r['name'],8.9,'B',ink,384);t(573,y,'%02d.%d  →'%(i,j),9,'B',green,None,True)
            t(122,y+12,r['reason'],8.2,'R',muted,450);rule(y+19);link(38,y-10,536,29,'g'+str(i))
        c.showPage()
    assert c.getPageNumber()==146
    start('Editorial notes','sources','Sources and limits');heading('07   /   Editorial notes','What this edition covers')
    block(160,'Depth and scope','The eleven schools cover 297 pathways and 891 subtopic slots. The 24 expanded lessons demonstrate how to turn an outline into a worked study. The pathways are selective and the exercises are illustrative. They do not represent completed employee training, professional authorization or an accredited doctoral program.')
    block(278,'Using the references','The 198 book entries are recommended readings. They include repeated titles where relevant. Study links include full courses, syllabi, shorter lessons and examples. Some resources are archived or paid. A shared repository illustrates a related technique and may cover only part of a group. Check version, license and context before adoption.')
    block(398,'Assignment provenance','The starting points reflect a public Daftar snapshot including 109 role charters, 23 library roles, 22 skills, 4 templates, 13 office definitions, 48 departments, 89 employee entries and 5 office managers. Counts include example positions and overlapping assignments. The offline reader links back to the source definitions.')
    block(515,'Maintenance','Each edition should have a subject reviewer and a second reviewer for links and worked calculations. Keep stable field identifiers, record corrections in Git and retain prior releases. Prioritize deeper units in response to documented gaps in learner work.')
    t(38,634,'Further reading and project files',13,'B',ink)
    for j,(title,url) in enumerate([
        ('QAA   /   Doctoral degree characteristics','https://www.qaa.ac.uk/the-quality-code/characteristics-statements/characteristics-statement-doctoral-degrees'),
        ('SFIA   /   Skills and responsibility','https://sfia-online.org/en/about-sfia/how-sfia-works'),
        ('The Turing Way   /   Reproducible research','https://book.the-turing-way.org/reproducible-research/reproducible-research/'),
        ('Daftar   /   Coursework branch and implementation plan','https://github.com/occult-kranti/engineering-intelligence-atlas/tree/feat/employees-zero-to-phd-20261226/projects/employee-coursework')]):
        y=662+j*30;t(38,y,title+'   ↗',10,'B',green);link(38,y-17,530,28,url)
    c.showPage();c.save()

