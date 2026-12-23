//+------------------------------------------------------------------+
//|                                             TradeJournalSync.mq5 |
//|  Pushes closed trades, balance operations, open positions and     |
//|  account info from this MT5 account to your Trade Journal server. |
//|  Attach to ANY chart (it never places or modifies orders).        |
//|                                                                  |
//|  Setup:                                                           |
//|   1. Tools > Options > Expert Advisors > tick "Allow WebRequest   |
//|      for listed URL" and add your Convex site URL, e.g.           |
//|      https://happy-animal-123.convex.site   (no trailing slash)   |
//|   2. Create the account in the journal (Accounts page) and copy   |
//|      its API key (shown once) into the InpApiKey input below.     |
//|   3. Enable "Algo Trading" in the toolbar. Repeat for each        |
//|      MT5 account / terminal (each account has its own API key).   |
//+------------------------------------------------------------------+
#property copyright "Trade Journal"
#property version   "2.00"
#property description "Syncs MT5 trade history to the Trade Journal dashboard (read-only)."

input string InpServerUrl      = "https://YOUR-DEPLOYMENT.convex.site"; // Convex site URL (ends in .convex.site)
input string InpApiKey         = "";                      // API key from the journal's Accounts page
input int    InpHeartbeatSec   = 300;                     // Balance/floating update every N seconds (0 = off). Trades are sent only when one closes.
input int    InpHistoryDays    = 0;                       // Days of history on first sync (0 = everything)
input bool   InpSendOpen       = true;                    // Send floating positions
input bool   InpCalcExcursion  = true;                    // Calculate MAE / MFE from M1 bars
input int    InpBatchSize      = 50;                      // Trades per request

bool     gBusy        = false;
bool     gNeedTrades  = true;   // a trade closed (or first run): push history
int      gSecs        = 0;      // seconds since the last attempt
int      gWait        = 3;      // seconds to wait before the next trade push (debounce / retry back-off)
string   gStatus      = "starting...";

//+------------------------------------------------------------------+
string Esc(string s)
{
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   StringReplace(s, "\r", " ");
   StringReplace(s, "\n", " ");
   StringReplace(s, "\t", " ");
   return s;
}
string Num(double v, int d = 8) { return DoubleToString(v, d); }
string Str(string k, string v) { return "\"" + k + "\":\"" + Esc(v) + "\""; }
string Dbl(string k, double v)  { return "\"" + k + "\":" + Num(v); }
string Lng(string k, long v)    { return "\"" + k + "\":" + IntegerToString(v); }

string GvName() { return "TJ_" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + "_last"; }

//+------------------------------------------------------------------+
int OnInit()
{
   if(StringLen(InpApiKey) < 8)
   {
      Alert("TradeJournalSync: please set InpApiKey (copy it from the Accounts page of your journal).");
      return INIT_PARAMETERS_INCORRECT;
   }
   EventSetTimer(1);
   gNeedTrades = true;
   gWait = 3;
   gStatus = "waiting for first sync";
   Comment("Trade Journal Sync: ", gStatus);
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
}

void OnTradeTransaction(const MqlTradeTransaction &trans, const MqlTradeRequest &request, const MqlTradeResult &result)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD) // a deal happened: push trades in a few seconds (batches rapid closes)
   {
      gNeedTrades = true;
      gWait = 3;
      gSecs = 0;
   }
}

// Called every second. Network traffic only happens when a trade closed, or on the slow heartbeat.
void OnTimer()
{
   gSecs++;
   if(gNeedTrades && gSecs >= gWait)
   {
      gSecs = 0;
      bool ok = Sync(true);
      gNeedTrades = !ok;
      gWait = ok ? 3 : 60;          // on failure retry in a minute
   }
   else if(!gNeedTrades && InpHeartbeatSec > 0 && gSecs >= MathMax(30, InpHeartbeatSec))
   {
      gSecs = 0;
      Sync(false);
   }
}

//+------------------------------------------------------------------+
bool Post(string body)
{
   char data[], result[];
   string resHeaders;
   int sz = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(sz > 0) ArrayResize(data, sz - 1); // drop terminating zero
   string headers = "Content-Type: application/json\r\nX-API-Key: " + InpApiKey + "\r\n";
   ResetLastError();
   string base = InpServerUrl;
   while(StringLen(base) > 0 && StringSubstr(base, StringLen(base) - 1, 1) == "/") base = StringSubstr(base, 0, StringLen(base) - 1);
   int code = WebRequest("POST", base + "/ingest", headers, 20000, data, result, resHeaders);
   if(code == -1)
   {
      int err = GetLastError();
      gStatus = "WebRequest error " + IntegerToString(err) + " - allow " + base + " in Tools > Options > Expert Advisors (Ctrl+O)";
      Print("TradeJournalSync: ", gStatus);
      return false;
   }
   if(code != 200)
   {
      gStatus = "server replied " + IntegerToString(code) + ": " + CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
      Print("TradeJournalSync: ", gStatus);
      return false;
   }
   return true;
}

//+------------------------------------------------------------------+
string AccountJson(long off)
{
   double bal = AccountInfoDouble(ACCOUNT_BALANCE);
   double eq  = AccountInfoDouble(ACCOUNT_EQUITY);
   long mode  = AccountInfoInteger(ACCOUNT_TRADE_MODE);
   string m   = (mode == ACCOUNT_TRADE_MODE_REAL) ? "live" : "demo";
   string s = "{";
   s += Lng("login", AccountInfoInteger(ACCOUNT_LOGIN)) + ",";
   s += Str("name", AccountInfoString(ACCOUNT_NAME)) + ",";
   s += Str("server", AccountInfoString(ACCOUNT_SERVER)) + ",";
   s += Str("broker", AccountInfoString(ACCOUNT_COMPANY)) + ",";
   s += Str("currency", AccountInfoString(ACCOUNT_CURRENCY)) + ",";
   s += Lng("leverage", AccountInfoInteger(ACCOUNT_LEVERAGE)) + ",";
   s += Dbl("balance", bal) + ",";
   s += Dbl("equity", eq) + ",";
   s += Dbl("margin", AccountInfoDouble(ACCOUNT_MARGIN)) + ",";
   s += Dbl("freeMargin", AccountInfoDouble(ACCOUNT_MARGIN_FREE)) + ",";
   s += Dbl("floating", eq - bal) + ",";
   s += Str("mode", m);
   s += "}";
   return s;
}

string OpenPositionsJson()
{
   string s = "[";
   int n = PositionsTotal();
   bool first = true;
   for(int i = 0; i < n; i++)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0) continue;
      long type = PositionGetInteger(POSITION_TYPE);
      if(!first) s += ",";
      first = false;
      s += "{";
      s += Lng("ticket", (long)tk) + ",";
      s += Str("symbol", PositionGetString(POSITION_SYMBOL)) + ",";
      s += Str("direction", type == POSITION_TYPE_BUY ? "Long" : "Short") + ",";
      s += Dbl("volume", PositionGetDouble(POSITION_VOLUME)) + ",";
      s += Lng("openTime", (long)PositionGetInteger(POSITION_TIME)) + ",";
      s += Dbl("openPrice", PositionGetDouble(POSITION_PRICE_OPEN)) + ",";
      s += Dbl("price", PositionGetDouble(POSITION_PRICE_CURRENT)) + ",";
      s += Dbl("sl", PositionGetDouble(POSITION_SL)) + ",";
      s += Dbl("tp", PositionGetDouble(POSITION_TP)) + ",";
      s += Dbl("profit", PositionGetDouble(POSITION_PROFIT)) + ",";
      s += Dbl("swap", PositionGetDouble(POSITION_SWAP));
      s += "}";
   }
   return s + "]";
}

//+------------------------------------------------------------------+
// Builds the JSON of one fully closed position (aggregating partial closes). "" if still open.
string BuildTrade(ulong pid)
{
   if(PositionSelectByTicket(pid)) return "";          // still (partially) open
   if(!HistorySelectByPosition(pid)) return "";
   int n = HistoryDealsTotal();

   double inVol = 0, inPx = 0, outVol = 0, outPx = 0;
   double profit = 0, comm = 0, swap = 0, fee = 0;
   datetime tOpen = 0, tClose = 0;
   long dirType = -1;
   string symbol = "", cmt = "";
   long magic = 0;
   double sl = 0, tp = 0, outSl = 0;

   for(int i = 0; i < n; i++)
   {
      ulong tk = HistoryDealGetTicket(i);
      if(tk == 0) continue;
      long type = HistoryDealGetInteger(tk, DEAL_TYPE);
      if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;
      long entry = HistoryDealGetInteger(tk, DEAL_ENTRY);
      double v = HistoryDealGetDouble(tk, DEAL_VOLUME);
      double p = HistoryDealGetDouble(tk, DEAL_PRICE);
      datetime t = (datetime)HistoryDealGetInteger(tk, DEAL_TIME);

      profit += HistoryDealGetDouble(tk, DEAL_PROFIT);
      comm   += HistoryDealGetDouble(tk, DEAL_COMMISSION);
      swap   += HistoryDealGetDouble(tk, DEAL_SWAP);
      fee    += HistoryDealGetDouble(tk, DEAL_FEE);
      symbol  = HistoryDealGetString(tk, DEAL_SYMBOL);

      if(entry == DEAL_ENTRY_IN)
      {
         if(dirType < 0)
         {
            dirType = type;
            tOpen = t;
            cmt = HistoryDealGetString(tk, DEAL_COMMENT);
            magic = HistoryDealGetInteger(tk, DEAL_MAGIC);
            sl = HistoryDealGetDouble(tk, DEAL_SL);
            tp = HistoryDealGetDouble(tk, DEAL_TP);
            if(sl == 0)
            {
               ulong ord = (ulong)HistoryDealGetInteger(tk, DEAL_ORDER);
               if(ord > 0 && HistoryOrderSelect(ord))
               {
                  sl = HistoryOrderGetDouble(ord, ORDER_SL);
                  tp = HistoryOrderGetDouble(ord, ORDER_TP);
               }
            }
         }
         inVol += v; inPx += p * v;
      }
      else
      {
         outVol += v; outPx += p * v;
         if(t > tClose) tClose = t;
         if(outSl == 0) outSl = HistoryDealGetDouble(tk, DEAL_SL);
      }
   }
   if(dirType < 0 || outVol <= 0 || inVol <= 0 || StringLen(symbol) == 0) return "";

   double openPrice  = inPx / inVol;
   double closePrice = outPx / outVol;
   bool   isLong     = (dirType == DEAL_TYPE_BUY);
   ENUM_ORDER_TYPE ot = isLong ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;

   // fall back to the final SL only when it still sits on the risk side of the entry
   if(sl == 0 && outSl > 0 && ((isLong && outSl < openPrice) || (!isLong && outSl > openPrice))) sl = outSl;

   SymbolSelect(symbol, true);
   double risk = 0;
   if(sl > 0)
   {
      double loss = 0;
      if(OrderCalcProfit(ot, symbol, inVol, openPrice, sl, loss)) risk = MathAbs(loss);
   }

   string mae = "null", mfe = "null";
   if(InpCalcExcursion && tClose > tOpen)
   {
      MqlRates rates[];
      int c = CopyRates(symbol, PERIOD_M1, tOpen, tClose, rates);
      if(c > 0)
      {
         double hi = rates[0].high, lo = rates[0].low;
         for(int k = 1; k < c; k++) { if(rates[k].high > hi) hi = rates[k].high; if(rates[k].low < lo) lo = rates[k].low; }
         double favPx = isLong ? hi : lo;
         double advPx = isLong ? lo : hi;
         double fav = 0, adv = 0;
         if(OrderCalcProfit(ot, symbol, inVol, openPrice, favPx, fav)) mfe = Num(MathMax(0.0, fav), 2);
         if(OrderCalcProfit(ot, symbol, inVol, openPrice, advPx, adv)) mae = Num(MathMin(0.0, adv), 2);
      }
   }

   string s = "{";
   s += Lng("positionId", (long)pid) + ",";
   s += Str("symbol", symbol) + ",";
   s += Str("direction", isLong ? "Long" : "Short") + ",";
   s += Dbl("volume", inVol) + ",";
   s += Lng("openTime", (long)tOpen) + ",";
   s += Lng("closeTime", (long)tClose) + ",";
   s += Dbl("openPrice", openPrice) + ",";
   s += Dbl("closePrice", closePrice) + ",";
   s += Dbl("sl", sl) + ",";
   s += Dbl("tp", tp) + ",";
   s += Dbl("profit", profit) + ",";
   s += Dbl("commission", comm) + ",";
   s += Dbl("swap", swap) + ",";
   s += Dbl("fee", fee) + ",";
   s += Dbl("risk", risk) + ",";
   s += "\"mae\":" + mae + ",";
   s += "\"mfe\":" + mfe + ",";
   s += Lng("magic", magic) + ",";
   s += Str("comment", cmt);
   s += "}";
   return s;
}

//+------------------------------------------------------------------+
// withTrades = true : read closed-trade history and push it (plus account info and open positions)
// withTrades = false: light heartbeat, only account info (balance/equity) and open positions
// Returns true when the server accepted everything.
bool Sync(bool withTrades)
{
   if(gBusy) return false;
   gBusy = true;

   datetime now = TimeCurrent();
   string gv = GvName();

   string trades[];
   string bal[];

   if(withTrades)
   {
      datetime from = 0;
      datetime last = GlobalVariableCheck(gv) ? (datetime)(long)GlobalVariableGet(gv) : 0;
      if(last > 0)                 from = last - 1 * 86400;          // 1 day overlap so late closes are never missed (unchanged trades cost nothing server-side)
      else if(InpHistoryDays > 0)  from = now - (datetime)InpHistoryDays * 86400;

      if(!HistorySelect(from, now + 86400))
      {
         gStatus = "HistorySelect failed";
         gBusy = false;
         return false;
      }

      // 1) collect closing deals' position ids and balance operations
      ulong pids[];
      int total = HistoryDealsTotal();
      for(int i = 0; i < total; i++)
      {
         ulong tk = HistoryDealGetTicket(i);
         if(tk == 0) continue;
         long type = HistoryDealGetInteger(tk, DEAL_TYPE);
         if(type == DEAL_TYPE_BALANCE)
         {
            int b = ArraySize(bal);
            ArrayResize(bal, b + 1);
            bal[b] = "{" + Lng("ticket", (long)tk) + "," + Lng("time", (long)HistoryDealGetInteger(tk, DEAL_TIME)) + "," +
                     Dbl("amount", HistoryDealGetDouble(tk, DEAL_PROFIT)) + "," + Str("comment", HistoryDealGetString(tk, DEAL_COMMENT)) + "}";
            continue;
         }
         if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;
         if(HistoryDealGetInteger(tk, DEAL_ENTRY) == DEAL_ENTRY_IN) continue;
         ulong pid = (ulong)HistoryDealGetInteger(tk, DEAL_POSITION_ID);
         bool seen = false;
         for(int j = ArraySize(pids) - 1; j >= 0; j--) if(pids[j] == pid) { seen = true; break; }
         if(!seen) { int p = ArraySize(pids); ArrayResize(pids, p + 1); pids[p] = pid; }
      }

      // 2) build trade JSON (HistorySelectByPosition replaces the selection, so ids were collected first)
      for(int i = 0; i < ArraySize(pids); i++)
      {
         string tj = BuildTrade(pids[i]);
         if(tj == "") continue;
         int k = ArraySize(trades);
         ArrayResize(trades, k + 1);
         trades[k] = tj;
      }
   }

   // 3) send in batches
   long rawOff = (long)(TimeTradeServer() - TimeGMT());
   long off = ((rawOff + (rawOff >= 0 ? 450 : -450)) / 900) * 900;   // round to 15 min
   string acct = AccountJson(off);
   string balJ = "[";
   for(int i = 0; i < ArraySize(bal); i++) balJ += (i ? "," : "") + bal[i];
   balJ += "]";
   string openJ = InpSendOpen ? OpenPositionsJson() : "";

   int nTr = ArraySize(trades);
   int batch = MathMax(1, MathMin(150, InpBatchSize));
   int sent = 0;
   bool ok = true;
   int req = 0;
   for(int start = 0; start < nTr || req == 0; start += batch)
   {
      string arr = "[";
      int end = MathMin(nTr, start + batch);
      for(int i = start; i < end; i++) arr += (i > start ? "," : "") + trades[i];
      arr += "]";
      string body = "{" + Lng("serverOffset", off) + ",\"account\":" + acct + ",\"trades\":" + arr;
      if(req == 0)
      {
         if(withTrades) body += ",\"balanceOps\":" + balJ;
         if(InpSendOpen) body += ",\"open\":" + openJ;
      }
      body += "}";
      if(!Post(body)) { ok = false; break; }
      sent += (end - start);
      req++;
   }

   if(ok)
   {
      if(withTrades) GlobalVariableSet(gv, (double)now);
      gStatus = "OK - " + (withTrades ? IntegerToString(sent) + " trades pushed" : "heartbeat") + " at " + TimeToString(TimeLocal(), TIME_DATE | TIME_SECONDS);
   }
   Comment("Trade Journal Sync (", AccountInfoInteger(ACCOUNT_LOGIN), "): ", gStatus);
   gBusy = false;
   return ok;
}
//+------------------------------------------------------------------+
