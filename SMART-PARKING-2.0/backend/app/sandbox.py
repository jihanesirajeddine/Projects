"""Hosted checkout. Only test endpoints and test keys. No PANs or CVVs."""
import os, re, base64, json
from decimal import Decimal, ROUND_HALF_UP
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from fastapi import HTTPException

PP='https://api-m.sandbox.paypal.com'
STRIPE='https://api.stripe.com/v1/checkout/sessions'

def providers():
    result={}
    if os.getenv('STRIPE_TEST_KEY','').startswith('sk_test_'):
        result['stripe']='MAD'
    rate=os.getenv('PAYPAL_TEST_MAD_PER_USD','')
    if (os.getenv('PAYPAL_SANDBOX_ID') and os.getenv('PAYPAL_SANDBOX_SECRET')
        and re.fullmatch(r'[0-9]{1,3}(?:\.[0-9]{1,4})?',rate) and Decimal(rate)>0):
        result['paypal']=rate
    return result

def call(url,auth,data=None,form=False,request_id=None):
    headers={'Authorization':auth,'Accept':'application/json'}
    if request_id:headers['PayPal-Request-Id']=request_id
    if data is not None:
        headers['Content-Type']='application/x-www-form-urlencoded' if form else 'application/json'
        data=(urlencode(data) if form else json.dumps(data)).encode()
    with urlopen(Request(url,data=data,headers=headers),timeout=6) as response:
        return json.load(response)

def transaction(method,receipt,cents,op,session):
    try:
        return checkout(method,receipt,cents,op,session)
    except Exception:
        raise HTTPException(502,'Service de test indisponible ou autorisation incomplète. Vérifiez votre compte sandbox.') from None

def checkout(method,receipt,cents,op,session):
    if method not in providers():return False
    create=op=='checkout'
    if not create and not re.fullmatch('[a-zA-Z0-9_-]{5,255}',session):return False
    back=os.getenv('CHECKOUT_RETURN_URL','http://localhost:8000/checkout-return')
    if method=='stripe':
        auth='Bearer '+os.environ['STRIPE_TEST_KEY']
        if create:
            s=call(STRIPE,auth,{'mode':'payment','client_reference_id':receipt,
                'payment_method_types[0]':'card','line_items[0][price_data][currency]':'mad',
                'line_items[0][price_data][unit_amount]':cents,'line_items[0][quantity]':1,
                'line_items[0][price_data][product_data][name]':'Smart Parking · TEST',
                'success_url':back,'cancel_url':back},True)
            if s['livemode'] or not s['url'].startswith('https://checkout.stripe.com/'):raise ValueError()
            return dict(url=s['url'],session=s['id'])
        s=call(STRIPE+'/'+session,auth)
        return (s['livemode'] is False and s['client_reference_id']==receipt and s['currency']=='mad'
                and s['amount_total']==cents and s['payment_status']=='paid' and s['status']=='complete')
    pair=os.environ['PAYPAL_SANDBOX_ID']+':'+os.environ['PAYPAL_SANDBOX_SECRET']
    auth='Basic '+base64.b64encode(pair.encode()).decode()
    token=call(PP+'/v1/oauth2/token',auth,{'grant_type':'client_credentials'},True)
    auth='Bearer '+token['access_token']
    orders=PP+'/v2/checkout/orders'
    usd=(Decimal(cents)/100/Decimal(providers()['paypal'])).quantize(Decimal('.01'),ROUND_HALF_UP)
    amount={'currency_code':'USD','value':str(usd)}
    if create:
        s=call(orders,auth,{'intent':'CAPTURE','purchase_units':[{'custom_id':receipt,'amount':amount}],
            'application_context':{'shipping_preference':'NO_SHIPPING','return_url':back,'cancel_url':back}})
        url=next(x['href'] for x in s['links'] if x['rel']=='approve')
        if not url.startswith('https://www.sandbox.paypal.com/'):raise ValueError()
        return dict(session=s['id'],url=url)
    url=orders+'/'+session
    s=call(url,auth)
    def matches(s):
        units=s['purchase_units']
        return len(units)==1 and units[0]['custom_id']==receipt and units[0]['amount']==amount
    if not matches(s):return False
    if s['status']=='APPROVED':
        call(url+'/capture',auth,{},request_id=receipt)
        s=call(url,auth)
    return (matches(s) and s['status']=='COMPLETED' and any(
        c['status']=='COMPLETED' and c['amount']==amount for c in s['purchase_units'][0]['payments']['captures']))
