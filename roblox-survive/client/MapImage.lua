-- The world map as one picture. The terrain (workspace TerrainMap / CaveMap, 256 x 256 samples) is drawn
-- smoothly into an EditableImage: colours blend between samples, shores and cave walls get a thin dark
-- outline, and the parts you haven't explored fade out with soft edges. The same picture serves the full
-- map and the minimap, so neither has to build thousands of frames.
-- All the drawing is spread over many frames (a few milliseconds each), so opening the map or exploring
-- never freezes the game; after the first build only the rows whose explored cells changed are redrawn.
-- MapImage.new() returns nil if the device can't make EditableImages; :image() returns nil if one layer
-- can't be made. The caller then draws the old way.
local AssetService = game:GetService("AssetService")
local RunService = game:GetService("RunService")

local MapImage = {}
MapImage.__index = MapImage

local P = 768 -- pixels across the whole world (3072 studs: 4 studs a pixel)
local BUDGET = 0.003 -- seconds of drawing per frame at most

-- palettes: the same colours the old map used (index = palette number + 1)
local SURFACE = {
	{ 30, 78, 130 }, { 52, 110, 170 }, { 86, 140, 66 }, { 44, 104, 58 }, { 120, 100, 70 }, { 96, 78, 56 }, { 222, 200, 140 }, { 196, 150, 100 },
	{ 236, 242, 248 }, { 180, 214, 236 }, { 128, 128, 134 }, { 230, 96, 30 }, { 70, 62, 62 }, { 200, 196, 180 }, { 190, 160, 112 }, { 168, 78, 54 },
}
local SURFACE_SHADE = { 0.86, 0.94, 1, 1.08 }
local ROCK = { 34, 32, 36 }
local CAVES = { ROCK, { 52, 110, 170 }, { 240, 110, 30 }, { 150, 128, 100 }, { 120, 122, 132 }, { 200, 224, 240 }, { 210, 186, 130 }, { 96, 124, 72 }, { 116, 88, 80 }, { 206, 200, 178 } }
local CAVE_SHADE = { 0.8, 0.9, 1, 1.1 }
local OUTLINE = { surface = { 34, 46, 58 }, under = { 14, 12, 16 } }

-- per ground kind (0..15): its colour, whether it counts as "the other side" of an outline (water on the
-- surface, solid rock in the caves), and the brightness of its four hill shades
local function palette(layer)
	local pal = {}
	for p = 0, 15 do
		local base, shade, side
		if layer == "surface" then
			base, shade, side = SURFACE[p + 1] or SURFACE[11], SURFACE_SHADE, p <= 1 and 1 or 0
		else
			base, shade, side = CAVES[p + 1] or ROCK, p == 0 and { 1, 1, 1, 1 } or CAVE_SHADE, p == 0 and 1 or 0
		end
		pal[p] = { base[1], base[2], base[3], side, shade }
	end
	return pal
end

-- for each pixel column (or row): the two samples it falls between and the blend between them
local function axis(n)
	local i0, i1, f = table.create(P), table.create(P), table.create(P)
	for px = 0, P - 1 do
		local u = math.clamp((px + 0.5) / P * n - 0.5, 0, n - 1)
		local a = math.floor(u)
		i0[px], i1[px], f[px] = a, math.min(a + 1, n - 1), u - a
	end
	return i0, i1, f
end

local function smooth(a, b, x)
	local t = math.clamp((x - a) / (b - a), 0, 1)
	return t * t * (3 - 2 * t)
end

function MapImage.new()
	local ok = pcall(function() return AssetService.CreateEditableImage end)
	if not ok then return nil end
	local self = setmetatable({ layers = {}, explored = {} }, MapImage)
	task.spawn(function() self:worker() end)
	return self
end

-- the picture of a layer ("surface" or "under"); made (and drawn in the background) the first time
function MapImage:image(layer)
	local L = self.layers[layer]
	if L == false then return nil end
	if L then return L.img end
	local ok, img = pcall(function() return AssetService:CreateEditableImage({ Size = Vector2.new(P, P) }) end)
	-- the experience must allow the Mesh / Image APIs (Security settings): without it the image is made but
	-- can't be written. Try one pixel before trusting it.
	if ok and img then
		ok = pcall(function() img:WritePixelsBuffer(Vector2.zero, Vector2.one, buffer.create(4)) end)
		if not ok then pcall(function() img:Destroy() end) end
	end
	if not ok or not img then
		self.layers[layer] = false
		return nil
	end
	L = { img = img, layer = layer, base = buffer.create(P * P * 3), built = 0, dirty = {}, anyDirty = false }
	self.layers[layer] = L
	return img
end

-- the explored cells of a layer changed: mark the pixel rows around the changed cell rows
function MapImage:setExplored(layer, ex)
	if type(ex) ~= "string" then return end
	local old = self.explored[layer]
	self.explored[layer] = ex
	local L = self.layers[layer]
	if not L then return end
	local n = math.floor(math.sqrt(#ex) + 0.5)
	if n < 1 or n * n ~= #ex then return end
	for cz = 0, n - 1 do
		if not old or #old ~= #ex or old:sub(cz * n + 1, cz * n + n) ~= ex:sub(cz * n + 1, cz * n + n) then
			-- the soft edge reaches into the next cell, so redraw one cell row either side
			local y0 = math.max(0, math.floor((cz - 1) / n * P))
			local y1 = math.min(P - 1, math.ceil((cz + 2) / n * P))
			for y = y0, y1 do L.dirty[y] = true end
			L.anyDirty = true
		end
	end
end

-- the terrain colours of pixel rows y0..y1 into L.base
function MapImage:drawBase(L, y0, y1)
	-- read the (long) attribute once, not for every row
	if not L.map then
		local m = workspace:GetAttribute(L.layer == "surface" and "TerrainMap" or "CaveMap")
		local n = workspace:GetAttribute("TerrainMapN")
		if type(m) ~= "string" or type(n) ~= "number" or #m ~= n * n then return false end
		L.map, L.mapN = m, n
	end
	local map, tn = L.map, L.mapN
	if L.tn ~= tn then
		L.tn = tn
		L.pal = palette(L.layer)
		L.x0, L.x1, L.fx = axis(tn)
		L.z0, L.z1, L.fz = axis(tn)
		L.rowCache = {}
	end
	local pal, x0s, x1s, fxs = L.pal, L.x0, L.x1, L.fx
	local line = OUTLINE[L.layer]
	local function codes(z)
		local r = L.rowCache[z]
		if not r then
			r = { string.byte(map, z * tn + 1, z * tn + tn) }
			for i = 1, tn do r[i] = r[i] - 48 end
			L.rowCache[z] = r
			-- only the rows near the one being drawn are needed
			L.rowCache[z - 3] = nil
		end
		return r
	end
	-- Crisp, rounded areas instead of blur or blocks: each pixel takes ONE ground kind, the one with the most
	-- weight among the four samples round it, so borders run diagonally between samples; only the single
	-- pixel on a border is mixed (anti-aliasing). The hill shade alone is blended smoothly.
	local edge = 1.6 * tn / P -- how much the weights change across about one pixel
	local kind, weight = table.create(4, 0), table.create(4, 0)
	local base = L.base
	for py = y0, y1 do
		local za, zb, fz = L.z0[py], L.z1[py], L.fz[py]
		local ra, rb = codes(za), codes(zb)
		local o = py * P * 3
		for px = 0, P - 1 do
			local xa, xb, fx = x0s[px] + 1, x1s[px] + 1, fxs[px]
			local v1, v2, v3, v4 = ra[xa], ra[xb], rb[xa], rb[xb]
			local w1, w2, w3, w4 = (1 - fx) * (1 - fz), fx * (1 - fz), (1 - fx) * fz, fx * fz
			local k1, k2, k3, k4 = v1 // 4, v2 // 4, v3 // 4, v4 // 4
			local r, g, b, shade
			local c1 = pal[k1] or pal[10]
			shade = c1[5][v1 % 4 + 1] * w1 + (pal[k2] or pal[10])[5][v2 % 4 + 1] * w2
				+ (pal[k3] or pal[10])[5][v3 % 4 + 1] * w3 + (pal[k4] or pal[10])[5][v4 % 4 + 1] * w4
			if k1 == k2 and k1 == k3 and k1 == k4 then
				r, g, b = c1[1], c1[2], c1[3]
			else
				-- the two kinds with the most weight here
				kind[1], kind[2], kind[3], kind[4] = k1, k2, k3, k4
				weight[1], weight[2], weight[3], weight[4] = w1, w2, w3, w4
				for i = 2, 4 do
					for j = 1, i - 1 do
						if kind[i] == kind[j] then weight[j] += weight[i] weight[i] = -1 break end
					end
				end
				local best, second, bw, sw = k1, nil, -1, -1
				for i = 1, 4 do
					local w = weight[i]
					if w > bw then
						second, sw = best, bw
						best, bw = kind[i], w
					elseif w > sw then
						second, sw = kind[i], w
					end
				end
				local A, B = pal[best] or pal[10], pal[second or best] or pal[10]
				local t = math.clamp(0.5 + (bw - math.max(sw, 0)) / edge, 0.5, 1)
				r = B[1] + (A[1] - B[1]) * t
				g = B[2] + (A[2] - B[2]) * t
				b = B[3] + (A[3] - B[3]) * t
				-- a thin dark line where land meets water (or open cave meets rock)
				local side = c1[4] * w1 + (pal[k2] or pal[10])[4] * w2 + (pal[k3] or pal[10])[4] * w3 + (pal[k4] or pal[10])[4] * w4
				local off = math.abs(side - 0.5)
				if off < edge * 0.6 then
					local k = (1 - off / (edge * 0.6)) * 0.75
					r, g, b = r + (line[1] - r) * k, g + (line[2] - g) * k, b + (line[3] - b) * k
				end
			end
			buffer.writeu8(base, o, math.clamp(r * shade, 0, 255))
			buffer.writeu8(base, o + 1, math.clamp(g * shade, 0, 255))
			buffer.writeu8(base, o + 2, math.clamp(b * shade, 0, 255))
			o += 3
		end
	end
	return true
end

-- terrain + explored (as transparency) for pixel rows y0..y1, written into the picture
function MapImage:drawFog(L, y0, y1)
	local ex = self.explored[L.layer] or ""
	local n = math.floor(math.sqrt(#ex) + 0.5)
	local rows = y1 - y0 + 1
	local out = buffer.create(P * rows * 4)
	local base = L.base
	if n >= 1 and n * n == #ex then
		if L.en ~= n then
			L.en = n
			L.ex0, L.ex1, L.efx = axis(n)
			L.ez0, L.ez1, L.efz = axis(n)
		end
		local one = string.byte("1")
		local ex0, ex1, efx = L.ex0, L.ex1, L.efx
		for py = y0, y1 do
			local za, zb, fz = L.ez0[py], L.ez1[py], L.efz[py]
			local oa, ob = za * n + 1, zb * n + 1
			local i = py * P * 3
			local o = (py - y0) * P * 4
			for px = 0, P - 1 do
				local xa, xb, fx = ex0[px], ex1[px], efx[px]
				local e = ((string.byte(ex, oa + xa) == one and 1 or 0) * (1 - fx) + (string.byte(ex, oa + xb) == one and 1 or 0) * fx) * (1 - fz)
					+ ((string.byte(ex, ob + xa) == one and 1 or 0) * (1 - fx) + (string.byte(ex, ob + xb) == one and 1 or 0) * fx) * fz
				local a = smooth(0.25, 0.75, e)
				if a > 0 then
					buffer.writeu8(out, o, buffer.readu8(base, i))
					buffer.writeu8(out, o + 1, buffer.readu8(base, i + 1))
					buffer.writeu8(out, o + 2, buffer.readu8(base, i + 2))
					buffer.writeu8(out, o + 3, a * 255)
				end
				i += 3
				o += 4
			end
		end
	end
	-- never let a failed write stop the drawing of the other layer
	pcall(function() L.img:WritePixelsBuffer(Vector2.new(0, y0), Vector2.new(P, rows), out) end)
end

-- draws a little each frame: first the whole picture top to bottom, then whatever exploring changed
function MapImage:worker()
	while true do
		local busy = false
		local t0 = os.clock()
		for _, L in pairs(self.layers) do
			if L and os.clock() - t0 < BUDGET then
				if L.built < P then
					busy = true
					-- as many rows as fit in this frame's budget
					local y0, y = L.built, L.built
					while y < P and os.clock() - t0 < BUDGET * 0.6 do
						if not self:drawBase(L, y, y) then break end
						y += 1
					end
					if y > y0 then
						self:drawFog(L, y0, y - 1)
						L.built = y
					else
						task.wait(1) -- the map data hasn't arrived yet
					end
				elseif L.anyDirty then
					busy = true
					-- redraw the next run of dirty rows
					local y0
					for y = 0, P - 1 do if L.dirty[y] then y0 = y break end end
					if not y0 then
						L.anyDirty = false
					else
						local y1 = y0
						while y1 + 1 < P and L.dirty[y1 + 1] and y1 - y0 < 48 do y1 += 1 end
						for y = y0, y1 do L.dirty[y] = nil end
						self:drawFog(L, y0, y1)
					end
				end
			end
		end
		if busy then RunService.Heartbeat:Wait() else task.wait(0.25) end
	end
end

-- how much of each picture is drawn (for tests)
function MapImage:progress(layer)
	local L = self.layers[layer]
	return L and L.built / P or 0
end

return MapImage
