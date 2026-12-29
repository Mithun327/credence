"""Generate a private, aggregate-only Excel workbook from an admin snapshot."""
from datetime import datetime, timezone
from io import BytesIO
import xlsxwriter

METRICS = [
    ('signup','New accounts'), ('post','Posts'), ('comment','Comments'),
    ('sprint','Sprints published'), ('join','Sprint joins'),
    ('submission','Submissions'), ('job','Jobs posted'), ('public','Portfolio projects')
]

def workbook(data):
    output=BytesIO()
    rows=data['series']
    counts=data['counts']
    navy='#10182D'
    rose='#AC3054'
    blue='#2858EB'
    with xlsxwriter.Workbook(output,{'in_memory':True}) as book:
        book.set_properties({'title':'Credence activity report','author':'Credence'})
        front=book.add_worksheet('Overview')
        daily=book.add_worksheet('Daily activity')
        def fmt(**opts):
            return book.add_format(dict({'font_name':'Calibri','font_size':11,'font_color':navy,
                'valign':'vcenter','align':'center'},**opts))
        brand=fmt(bg_color=navy,font_color='white',font_size=18,bold=True,align='left',indent=1)
        subtitle=fmt(bg_color='#E8EEFC',font_color='#304267',align='left',indent=1)
        head=fmt(bg_color=blue,font_color='white',bold=True)
        accent=fmt(bg_color=rose,font_color='white',bold=True)
        value=fmt(bg_color='#F1F5FF',bold=True,font_size=17,num_format='#,##0')
        foot=fmt(font_color='#485D7B',font_size=10,align='left',indent=1)
        pretty='dd mmm yyyy'
        styles=[(fmt(bg_color=bg,num_format=pretty),fmt(bg_color=bg,num_format='#,##0'),
                 fmt(bg_color=bg,align='left',indent=1,bold=True)) for bg in ('#F2F5FB','#FFFFFF')]
        stamp=datetime.fromtimestamp(data['now'],timezone.utc).strftime('%d %b %Y at %H:%M UTC')
        since=datetime.fromtimestamp(data['start'],timezone.utc).strftime('%d %b %Y')
        for sheet,title in [(front,'Platform overview'),(daily,'Daily activity')]:
            sheet.hide_gridlines(2)
            sheet.set_landscape()
            sheet.fit_to_pages(1,1 if sheet==front else 0)
            sheet.set_tab_color(blue if sheet==front else rose)
            sheet.set_default_row(21)
            sheet.set_row(0,37)
            sheet.set_row(1,26)
            sheet.merge_range('A1:I1','</>   Credence     /     '+title,brand)
            sheet.merge_range('A2:I2',f"{data['days']} days    •    {rows[0]['day']} to {rows[-1]['day']}    •    Generated {stamp}",subtitle)
            sheet.set_footer('&LCredence     /     Internal&C&A&R&P of &N')
        daily.set_column('A:A',21)
        daily.set_column('B:I',23)
        daily.set_row(3,29)
        daily.write_row(3,0,['Date (UTC)']+[label for _,label in METRICS],head)
        for i,row in enumerate(rows,4):
            date,number,_=styles[i%2]
            daily.write_datetime(i,0,datetime.fromisoformat(row['day']),date)
            for col,(k,_) in enumerate(METRICS,1):
                daily.write(i,col,row[k],number)
        end=len(rows)+3
        daily.freeze_panes(4,1)
        daily.repeat_rows(0,3)
        daily.autofilter(3,0,end,8)
        daily.conditional_format(4,6,end,6,{'type':'data_bar','bar_color':'#95B4FF'})
        daily.merge_range(2,0,2,8,'Blank cells indicate unavailable history. A zero means no recorded activity.',foot)
        front.set_column('A:I',15)
        front.set_row(4,32)
        for i,(label,num) in enumerate([('Members',counts['builders']+counts['recruiters']),
                ('Connections',counts['connections']),('Open reports',counts['reports'])]):
            front.merge_range(3,i*3,3,i*3+2,label,accent if i==2 else head)
            front.merge_range(4,i*3,4,i*3+2,num,value)
        for col,label in enumerate(('Metric','Selected period','Prior period')):
            front.merge_range(6,col*3,6,col*3+2,label,head)
        for i,(k,label) in enumerate(METRICS,7):
            _,number,text=styles[i%2]
            front.merge_range(i,0,i,2,label,text)
            front.merge_range(i,3,i,5,data['current'][k],number)
            old=data['previous'][k]
            front.merge_range(i,6,i,8,old if old is not None else 'Unavailable',number)
        front.merge_range('A16:I16',f'Account tracking began {since}. Totals include today so far. Prior period covers the preceding {len(rows)} UTC days.',foot)
        front.merge_range('A17:I17','Membership and open reports are current. Activity excludes deleted records. Filter the Daily activity tab for individual dates.',foot)
        for title,kind,cols,offset in [('Posts and comments','line',[2,3],0),('Sprint joins and submissions','column',[5,6],464)]:
            chart=book.add_chart({'type':kind})
            for col,color in zip(cols,[blue,rose]):
                series={'name':['Daily activity',3,col],'categories':['Daily activity',4,0,end,0],
                        'values':['Daily activity',4,col,end,col]}
                if kind=='line':series['line']={'color':color,'width':2.25}
                else:series.update(fill={'color':color},border={'none':True})
                chart.add_series(series)
            chart.set_title({'name':title,'name_font':{'size':13,'color':navy}})
            chart.set_size({'width':446,'height':250})
            chart.set_x_axis({'date_axis':True,'num_format':'d mmm','major_unit':max(1,len(rows)//5),'major_unit_type':'days'})
            chart.set_y_axis({'min':0,'major_gridlines':{'visible':True,'line':{'color':'#E4EAF5'}}})
            chart.set_legend({'position':'bottom'})
            front.insert_chart('A19',chart,{'x_offset':offset})
        front.print_area('A1:I29')
    return output.getvalue()

