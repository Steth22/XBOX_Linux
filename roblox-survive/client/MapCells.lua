-- The old map drawing (strips of frames), used where the device can't make an EditableImage, and the
-- places to write the region names.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Biomes = require(Shared:WaitForChild("Biomes"))
local UI = require(script.Parent:WaitForChild("UI"))

local M = {}

local CAVE_COLOR = {
	forest = Color3.fromRGB(128, 112, 92), hills = Color3.fromRGB(128, 112, 92), mountains = Color3.fromRGB(112, 112, 124),
	snow = Color3.fromRGB(170, 205, 228), desert = Color3.fromRGB(204, 172, 120), jungle = Color3.fromRGB(74, 118, 82),
	volcano = Color3.fromRGB(160, 74, 40), beach = Color3.fromRGB(196, 186, 156),
}
local ROCK = Color3.fromRGB(34, 32, 36)
local REGION_COLOR = {
	forest = Color3.fromRGB(70, 128, 60), hills = Color3.fromRGB(128, 156, 88), snow = Color3.fromRGB(226, 232, 240),
	desert = Color3.fromRGB(218, 188, 128), mountains = Color3.fromRGB(128, 128, 138), beach = Color3.fromRGB(224, 208, 158),
	jungle = Color3.fromRGB(36, 104, 58), volcano = Color3.fromRGB(82, 52, 46),
}
local SEA = Color3.fromRGB(44, 92, 140)
-- the real ground of each map cell, sampled from the world (workspace TerrainMap)
local TPAL = { Color3.fromRGB(30, 78, 130), Color3.fromRGB(52, 110, 170), Color3.fromRGB(86, 140, 66), Color3.fromRGB(44, 104, 58),
	Color3.fromRGB(120, 100, 70), Color3.fromRGB(96, 78, 56), Color3.fromRGB(222, 200, 140), Color3.fromRGB(196, 150, 100),
	Color3.fromRGB(236, 242, 248), Color3.fromRGB(180, 214, 236), Color3.fromRGB(128, 128, 134), Color3.fromRGB(230, 96, 30),
	Color3.fromRGB(70, 62, 62), Color3.fromRGB(200, 196, 180), Color3.fromRGB(190, 160, 112), Color3.fromRGB(168, 78, 54) }
local TSHADE = { 0.86, 0.94, 1, 1.08 }
local tcache = {}
local function terrainColor(rx, rz, R)
	local tm = workspace:GetAttribute("TerrainMap")
	local tn = workspace:GetAttribute("TerrainMapN")
	if type(tm) ~= "string" or type(tn) ~= "number" or #tm ~= tn * tn then return nil end
	local x, z = rx * tn // R, rz * tn // R
	local k = z * tn + x + 1
	local v = string.byte(tm, k) - 48
	local col = tcache[v]
	if not col then
		local base = TPAL[v // 4 + 1] or TPAL[11]
		local f = TSHADE[v % 4 + 1]
		col = Color3.new(math.min(1, base.R * f), math.min(1, base.G * f), math.min(1, base.B * f))
		tcache[v] = col
	end
	return col
end
-- the caves, sampled the same way (workspace CaveMap): floors by material, water, lava, solid rock
local CPAL = { ROCK, Color3.fromRGB(52, 110, 170), Color3.fromRGB(240, 110, 30), Color3.fromRGB(150, 128, 100), Color3.fromRGB(120, 122, 132),
	Color3.fromRGB(200, 224, 240), Color3.fromRGB(210, 186, 130), Color3.fromRGB(96, 124, 72), Color3.fromRGB(116, 88, 80), Color3.fromRGB(206, 200, 178) }
local CSHADE = { 0.8, 0.9, 1, 1.1 }
local ccache = {}
local function caveColor(rx, rz, R)
	local cm = workspace:GetAttribute("CaveMap")
	local tn = workspace:GetAttribute("TerrainMapN")
	if type(cm) ~= "string" or type(tn) ~= "number" or #cm ~= tn * tn then return nil end
	local x, z = rx * tn // R, rz * tn // R
	local v = string.byte(cm, z * tn + x + 1) - 48
	local col = ccache[v]
	if not col then
		local p = v // 4
		local base = CPAL[p + 1] or ROCK
		local f = p == 0 and 1 or CSHADE[v % 4 + 1]
		col = Color3.new(math.min(1, base.R * f), math.min(1, base.G * f), math.min(1, base.B * f))
		ccache[v] = col
	end
	return col
end
local function cellColor(x, z)
	local d = math.max(math.abs(x), math.abs(z))
	if d > Biomes.SEA then return SEA end
	local col = REGION_COLOR[Biomes.at(x, z)] or REGION_COLOR.forest
	local n = math.floor(math.noise(x / 180, z / 180, 5.5) * 0.18 / 0.06 + 0.5) * 0.06
	if n == 0 then return col end
	return n > 0 and col:Lerp(Color3.new(1, 1, 1), n) or col:Lerp(Color3.new(0, 0, 0), -n)
end
-- draws the explored part of a layer into `parent` (px = pixels per map cell).
-- Each row is drawn as a few long strips of one colour (not one frame per cell), and only
-- rows whose explored cells changed are redrawn, so switching maps stays smooth.
function M.drawLayer(parent, px, layer, z, cache, ex, caveMask, maskN)
	local N = Config.MAP_CELLS
	local H = Biomes.HALF
	cache = cache or {}
	cache.rows = cache.rows or {}
	cache.sig = cache.sig or {}
	if #ex < N * N then return cache end
	local fine = layer == "under" and #caveMask == maskN * maskN
	local sub = fine and maskN // N or 1
	local R = N * sub -- rows / columns at drawing resolution
	local step = px / sub
	for cz = 0, N - 1 do
		local sig = ex:sub(cz * N + 1, cz * N + N)
		if cache.sig[cz] ~= sig then
			cache.sig[cz] = sig
			for _, f in ipairs(cache.rows[cz] or {}) do f:Destroy() end
			local frames = {}
			cache.rows[cz] = frames
			if sig:find("1", 1, true) then
				for rz = cz * sub, cz * sub + sub - 1 do
					local runStart, runColor = nil, nil
					local function flush(endX)
						if runStart then
							table.insert(frames, UI.frame({ Size = UDim2.fromOffset(math.ceil((endX - runStart) * step) + 1, math.ceil(step) + 1), Position = UDim2.fromOffset(math.floor(runStart * step), math.floor(rz * step)), BackgroundColor3 = runColor, BorderSizePixel = 0, ZIndex = z, Parent = parent }))
						end
						runStart, runColor = nil, nil
					end
					for rx = 0, R do
						local col = nil
						if rx < R then
							local cx = rx // sub
							if sig:sub(cx + 1, cx + 1) == "1" then
								local wx, wz = -H + (rx + 0.5) * (2 * H / R), -H + (rz + 0.5) * (2 * H / R)
								if layer == "under" and caveColor(rx, rz, R) then
									col = caveColor(rx, rz, R)
								elseif fine then
									local k = rz * maskN + rx + 1
									col = caveMask:sub(k, k) == "1" and (CAVE_COLOR[Biomes.at(wx, wz)] or CAVE_COLOR.forest) or ROCK
								elseif layer == "under" then
									col = ROCK
								else
									col = terrainColor(rx, rz, R) or cellColor(wx, wz)
								end
							end
						end
						if col ~= runColor then
							flush(rx)
							if col then runStart, runColor = rx, col end
						end
					end
				end
			end
		end
	end
	return cache
end
-- where to write each region's name: the sampled spot of that region closest to its average position
local regionCache = nil
function M.regionLabels()
	if regionCache then return regionCache end
	local H = Biomes.HALF
	local pts = {}
	for gx = 0, 47 do
		for gz = 0, 47 do
			local x, z = -H + (gx + 0.5) * (2 * H / 48), -H + (gz + 0.5) * (2 * H / 48)
			if math.max(math.abs(x), math.abs(z)) < Biomes.SEA - 40 then
				local b = Biomes.at(x, z)
				pts[b] = pts[b] or {}
				table.insert(pts[b], Vector2.new(x, z))
			end
		end
	end
	regionCache = {}
	for b, list in pairs(pts) do
		local sum = Vector2.zero
		for _, p in ipairs(list) do sum += p end
		local avg = sum / #list
		local best, bd = list[1], math.huge
		for _, p in ipairs(list) do
			local d = (p - avg).Magnitude
			if d < bd then best, bd = p, d end
		end
		table.insert(regionCache, { b, best.X, best.Y })
	end
	return regionCache
end
return M
